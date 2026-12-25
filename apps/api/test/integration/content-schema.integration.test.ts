import { SongFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("PocketBase content migrations", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it("creates the agreed collections with native record writes locked", async () => {
        for (const name of ["samples", "songs", "playlists", "stations"]) {
            const collection = await fixture.client.collections.getOne(name);

            expect(collection.createRule).toBeNull();
            expect(collection.updateRule).toBeNull();
            expect(collection.deleteRule).toBeNull();
            expect(collection.listRule).toBeNull();
        }

        const anonymous = new PocketBase(fixture.url);

        await expect(
            anonymous.collection("songs").create(SongFactory.build())
        ).rejects.toMatchObject({ status: 403 });
    });
});
