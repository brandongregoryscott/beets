import { EventSource } from "eventsource";
import { describe, afterAll, beforeAll, expect, it, vi } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SongStatsEvents } from "../realtime/song-stats-events.js";
import { SongStatsService } from "./song-stats-service.js";
import { SongStatsStore } from "./song-stats-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("SongStatsService", () => {
    beforeAll(async () => {
        vi.stubGlobal("EventSource", EventSource);
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
        vi.unstubAllGlobals();
    });

    it("accepts the shared Unicode Song ID limit through the transactional storage operation", async () => {
        const service = new SongStatsService(
            new SongStatsStore(fixture.client),
            new SongStatsEvents()
        );
        const songId = "😀".repeat(100);

        const written = await service.increment(songId, "like");
        const read = await service.get(songId);
        const rejected = await service.increment("😀".repeat(101), "like");

        expect(written.isOk && written.value).toEqual({
            dislikes: 0,
            likes: 1,
            listens: 0,
            songId,
        });
        expect(read.isOk && read.value).toEqual({
            dislikes: 0,
            likes: 1,
            listens: 0,
            songId,
        });
        expect(rejected.isErr && rejected.error.kind).toBe("invalid-song-id");
    });
});
