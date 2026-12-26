// @vitest-environment jsdom
import { act } from "react";
import { describe, afterEach, expect, it, vi } from "vitest";
import { StationsService } from "@/services/stations-service";
import { StationSnapshotFactory } from "@/test/factories";
import { renderHook } from "@/test/render-hook";
import { songTrack } from "@/utilities/song-track";
import { useStationSession } from "./use-station-session";

const players = vi.hoisted(
    () =>
        [] as {
            addToPlaylist: ReturnType<typeof vi.fn>;
            stop: ReturnType<typeof vi.fn>;
        }[]
);

vi.mock("@/audio/player", () => ({
    Player: class {
        addToPlaylist = vi.fn();

        getSnapshot = () => ({ isPlaying: false, positionSeconds: 0 });

        stop = vi.fn();

        subscribe = vi.fn(() => () => {});

        constructor() {
            players.push(this);
        }
    },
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
