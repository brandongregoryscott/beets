import { SongFactory } from "@beets/common/testing";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SongStore } from "./song-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

let store: SongStore;

describe("SongStore", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
        store = new SongStore(fixture.client);
        await fixture.client.collection("songs").create(SongFactory.build());
        await fixture.client
            .collection("songs")
            .create(SongFactory.build({ id: "song00000000002" }));
        await fixture.client.collection("songs").create(
            SongFactory.build({
                definition: { bpm: -1 },
                id: "song00000000003",
            })
        );
    }, 15000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it("queries referenced IDs in batches without exposing SDK record fields", async () => {
        const song = SongFactory.build();
        const missing = Array.from({ length: 100 }, (_value, index) =>
            index.toString().padStart(15, "0")
        );

        const result = await store.getMany([
            song.id,
            ...missing,
            "song00000000002",
            song.id,
        ]);

        expect(result.isOk && result.value).toEqual(
            new Map([
                [song.id, song],
                ["song00000000002", { ...song, id: "song00000000002" }],
            ])
        );
    });

    it("identifies malformed referenced Songs without reading unrelated records", async () => {
        const song = SongFactory.build();

        const valid = await store.getMany([song.id]);
        const malformed = await store.getMany(["song00000000003"]);

        expect(valid.isOk && valid.value.get(song.id)).toEqual(song);
        expect(malformed.isErr && malformed.error).toMatchObject({
            kind: "invalid-record",
            recordId: "song00000000003",
        });
    });
});
