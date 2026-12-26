import PocketBase from "pocketbase";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SongStatsStore } from "./song-stats-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("SongStatsStore", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it.each([false, true])(
        "preserves exact concurrent mixed increments (existing=%s)",
        async (existing) => {
            const songId = `concurrent-${existing}`;
            const initial = { dislikes: 13, likes: 11, listens: 17 };

            if (existing) {
                await fixture.client
                    .collection("songStats")
                    .create({ songId, ...initial });
            }

            const store = new SongStatsStore(fixture.client);
            const actions = ["like", "dislike", "listen"] as const;
            const results = await Promise.all(
                Array.from({ length: 120 }, (_unused, index) =>
                    store.increment(songId, actions[index % 3]).toPromise()
                )
            );

            expect(results.every((result) => result.isOk)).toBe(true);

            const records = await fixture.client
                .collection("songStats")
                .getFullList({
                    filter: fixture.client.filter("songId = {:songId}", {
                        songId,
                    }),
                });

            expect(records).toHaveLength(1);

            const result = await store.get(songId);

            expect(result.isOk && result.value).toEqual({
                dislikes: 40 + (existing ? initial.dislikes : 0),
                likes: 40 + (existing ? initial.likes : 0),
                listens: 40 + (existing ? initial.listens : 0),
                songId,
            });
        }
    );

    it("stores the longest accepted Unicode Song ID", async () => {
        const songId = "😀".repeat(100);
        const store = new SongStatsStore(fixture.client);

        const written = await store.increment(songId, "like");
        const read = await store.get(songId);

        expect(written.isOk && written.value.likes).toBe(1);
        expect(read.isOk && read.value).toEqual({
            dislikes: 0,
            likes: 1,
            listens: 0,
            songId,
        });
    });

    it("does not confuse a missing collection or dependency outage with an absent track", async () => {
        const broken = await startPocketBase(false);

        try {
            const result = await new SongStatsStore(broken.client).get(
                "missing"
            );

            expect(result.isErr && result.error.kind).toBe("storage-failed");
        } finally {
            await broken.stop();
        }

        const offline = new PocketBase(broken.url);
        const result = await new SongStatsStore(offline).get("missing");

        expect(result.isErr && result.error.kind).toBe("storage-unavailable");
    });

    it("denies anonymous creation and batch updates through collection rules", async () => {
        const record = await fixture.client
            .collection("songStats")
            .create({ likes: 4, songId: "protected" });
        const anonymous = new PocketBase(fixture.url);

        await expect(
            anonymous.collection("songStats").create({ songId: "anonymous" })
        ).rejects.toMatchObject({ status: 403 });

        const batch = anonymous.createBatch();

        batch.collection("songStats").update(record.id, { "likes+": 1 });
        await expect(batch.send()).rejects.toMatchObject({ status: 400 });
        expect(
            (await fixture.client.collection("songStats").getOne(record.id))
                .likes
        ).toBe(4);
    });
});
