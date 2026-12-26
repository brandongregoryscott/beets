// @vitest-environment jsdom
import { StationSnapshotFactory } from "@beets/common/testing";
import { act } from "react";
import { describe, afterEach, expect, it, vi } from "vitest";
import { StationsService } from "@/services/stations-service";
import { players } from "@/test/mock-player";
import { renderHook } from "@/test/render-hook";
import { songTrack } from "@/utilities/song-track";
import { useStationSession } from "./use-station-session";

vi.mock("@/audio/player", async () => ({
    Player: (await import("@/test/mock-player")).MockPlayer,
}));

const cleanups: (() => Promise<void>)[] = [];

describe("useStationSession", () => {
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0)) {
            await cleanup();
        }

        vi.restoreAllMocks();
        players.length = 0;
    });

    it("ignores stale API loads and stops its Player on navigation and unmount", async () => {
        const old =
            Promise.withResolvers<
                ReturnType<typeof StationSnapshotFactory.build>
            >();
        const current =
            Promise.withResolvers<
                ReturnType<typeof StationSnapshotFactory.build>
            >();

        vi.spyOn(StationsService, "load")
            .mockReturnValueOnce(old.promise)
            .mockReturnValueOnce(current.promise)
            .mockResolvedValue(StationSnapshotFactory.build());

        const hook = await renderHook(useStationSession, "first");

        cleanups.push(hook.unmount);
        await hook.rerender("second");
        await act(async () => {
            old.resolve(StationSnapshotFactory.build());
        });
        expect(players).toHaveLength(0);
        expect(hook.current.player).toBeNull();

        const snapshot = StationSnapshotFactory.build();

        await act(async () => {
            current.resolve(snapshot);
        });
        expect(hook.current.tracks).toEqual(
            snapshot.songs.map((song) => songTrack(song, snapshot.samples))
        );

        const [player] = players;

        await hook.rerender("third");
        expect(player.stop).toHaveBeenCalledOnce();
        expect(hook.current.player).not.toBe(player);

        const [, latest] = players;

        await cleanups.pop()?.();
        expect(latest.stop).toHaveBeenCalledOnce();
    });
});
