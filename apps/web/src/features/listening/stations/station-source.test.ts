import { StationSnapshotFactory } from "@beets/common/testing";
import { describe, afterEach, expect, it, vi } from "vitest";
import { StationsService } from "@/services/stations-service";
import { ApiStationSource } from "./station-source";

describe("ApiStationSource", () => {
    afterEach(() => vi.restoreAllMocks());

    function response() {
        const { songs, station } = StationSnapshotFactory.build();

        return {
            epochMs: station.epochMs,
            playlistId: station.playlistId,
            position: {
                endsAtMs: station.epochMs + ((8 * 60) / 90) * 1000,
                playlistIndex: 0,
                songId: songs[0].id,
                startsAtMs: station.epochMs,
            },
            serverNowMs: station.epochMs + 1000,
            stationId: station.id,
        };
    }

    it("uses server time and monotonic round-trip timing despite a wildly wrong browser clock", async () => {
        vi.spyOn(Date, "now").mockReturnValue(42);

        const monotonic = vi.spyOn(performance, "now").mockReturnValue(100);

        vi.spyOn(StationsService, "position").mockImplementationOnce(
            async () => {
                monotonic.mockReturnValue(300);

                return response();
            }
        );

        const source = new ApiStationSource(StationSnapshotFactory.build());
        const position = await source.resolve(new AbortController().signal);

        expect(position.offsetSeconds).toBe(1.1);
        monotonic.mockReturnValue(800);
        expect(source.nowMs()).toBe(
            StationSnapshotFactory.build().station.epochMs + 1600
        );
    });

    it("asks the API again if the current slot expired during delivery", async () => {
        const snapshot = StationSnapshotFactory.build();
        const first = response();

        first.serverNowMs = first.position.endsAtMs - 10;

        const next = response();

        next.position.startsAtMs = first.position.endsAtMs;
        next.position.endsAtMs +=
            first.position.endsAtMs - first.position.startsAtMs;
        next.serverNowMs = next.position.startsAtMs + 100;

        const clock = vi.spyOn(performance, "now").mockReturnValue(0);
        const position = vi
            .spyOn(StationsService, "position")
            .mockImplementationOnce(async () => {
                clock.mockReturnValue(100);

                return first;
            })
            .mockImplementationOnce(async () => {
                clock.mockReturnValue(120);

                return next;
            });
        const resolved = await new ApiStationSource(snapshot).resolve(
            new AbortController().signal
        );

        expect(position).toHaveBeenCalledTimes(2);
        expect(resolved.startsAtMs).toBe(next.position.startsAtMs);
        expect(resolved.offsetSeconds).toBeCloseTo(0.11, 3);
    });

    it("requires reload when the station's persisted schedule changed", async () => {
        const changed = response();

        changed.epochMs++;
        vi.spyOn(StationsService, "position").mockResolvedValue(changed);
        await expect(
            new ApiStationSource(StationSnapshotFactory.build()).resolve(
                new AbortController().signal
            )
        ).rejects.toThrow("Reload");
    });

    it("does not apply a response after playback was cancelled", async () => {
        const pending = Promise.withResolvers<ReturnType<typeof response>>();

        vi.spyOn(StationsService, "position").mockReturnValue(pending.promise);

        const controller = new AbortController();
        const loaded = new ApiStationSource(
            StationSnapshotFactory.build()
        ).resolve(controller.signal);

        controller.abort();
        pending.resolve(response());
        await expect(loaded).rejects.toThrow();
    });
});
