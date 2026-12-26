import Task from "true-myth/task";
import { describe, expect, it, vi } from "vitest";
import { MockSongStatsStore } from "../../test/mocks/index.js";
import { SongStatsEvents } from "../realtime/song-stats-events.js";
import { SongStatsService } from "./song-stats-service.js";

describe("SongStatsService", () => {
    it("returns typed validation failures before reaching storage, including Unicode limits", async () => {
        const store = new MockSongStatsStore();
        const service = new SongStatsService(store, new SongStatsEvents());

        for (const invalid of ["", undefined, ["array"], "😀".repeat(101)]) {
            const result = await service.get(invalid);

            expect(result.isErr && result.error.kind).toBe("invalid-song-id");
        }

        expect(store.get).not.toHaveBeenCalled();

        const stats = {
            dislikes: 0,
            likes: 0,
            listens: 0,
            songId: "😀".repeat(100),
        };

        store.get.mockReturnValue(Task.resolve(stats));

        const accepted = await service.get(stats.songId);

        expect(accepted.isOk && accepted.value).toEqual(stats);
    });

    it("publishes only confirmed custom writes, never failed or ambiguous writes", async () => {
        const stats = { dislikes: 0, likes: 1, listens: 0, songId: "track" };
        const store = new MockSongStatsStore();

        store.increment
            .mockReturnValueOnce(
                Task.reject({
                    cause: new Error("rejected"),
                    kind: "storage-failed",
                })
            )
            .mockReturnValueOnce(
                Task.reject({
                    cause: new Error("response lost"),
                    kind: "write-outcome-unknown",
                })
            )
            .mockReturnValueOnce(Task.resolve(stats));

        const events = new SongStatsEvents();
        const notification = vi.fn();

        events.watch("track", notification);
        notification.mockClear();

        const service = new SongStatsService(store, events);

        await service.increment("track", "like");
        await service.increment("track", "like");
        expect(notification).not.toHaveBeenCalled();
        await service.increment("track", "like");
        expect(notification).toHaveBeenCalledOnce();
    });
});
