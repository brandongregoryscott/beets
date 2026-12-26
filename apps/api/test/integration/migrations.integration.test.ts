import { SongFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { ApiConfig } from "../../src/config/api-config.js";
import { createLogger } from "../../src/logger.js";
import { ApiServer } from "../../src/runtime/api-server.js";
import { SongStatsStore } from "../../src/song-stats/song-stats-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("PocketBase migrations", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it("locks content collections against public access", async () => {
        for (const name of ["samples", "songs", "playlists", "stations"]) {
            expect(await fixture.client.collections.getOne(name)).toMatchObject(
                {
                    createRule: null,
                    deleteRule: null,
                    listRule: null,
                    updateRule: null,
                    viewRule: null,
                }
            );
        }

        await expect(
            new PocketBase(fixture.url)
                .collection("songs")
                .create(SongFactory.build())
        ).rejects.toMatchObject({ status: 403 });
    });

    it.each(["legacy", "current"])(
        "adopts an existing %s schema by name and preserves data and record identities",
        async (schema) => {
            const legacy = await startPocketBase(false);
            const collectionName =
                schema === "legacy" ? "track_stats" : "trackStats";
            const fieldName = schema === "legacy" ? "track_id" : "trackId";

            try {
                const collection = await legacy.client.collections.create({
                    fields: [
                        {
                            max: 100,
                            name: fieldName,
                            required: true,
                            type: "text",
                        },
                        ...["likes", "dislikes", "listens"].map((name) => ({
                            min: 0,
                            name,
                            type: "number",
                        })),
                    ],
                    indexes: [
                        `CREATE UNIQUE INDEX idx_track_stats_track_id ON ${collectionName} (${fieldName})`,
                    ],
                    name: collectionName,
                    type: "base",
                });
                const record = await legacy.client
                    .collection(collectionName)
                    .create({
                        dislikes: 5,
                        [fieldName]: "retained",
                        likes: 31,
                        listens: 203,
                    });

                await legacy.restart();

                const adopted =
                    await legacy.client.collections.getOne("songStats");

                expect(adopted.id).toBe(collection.id);
                expect(
                    await legacy.client
                        .collection("songStats")
                        .getOne(record.id)
                ).toMatchObject({
                    dislikes: 5,
                    likes: 31,
                    listens: 203,
                    songId: "retained",
                });
                // Restart a second time to exercise the migration ledger, not a manual schema.
                await legacy.restart();
                expect(
                    (
                        await new SongStatsStore(legacy.client).increment(
                            "retained",
                            "like"
                        )
                    ).isOk
                ).toBe(true);
                expect(
                    await legacy.client
                        .collection("songStats")
                        .getOne(record.id)
                ).toMatchObject({ likes: 32 });
                await expect(
                    legacy.client
                        .collection("songStats")
                        .create({ songId: "retained" })
                ).rejects.toMatchObject({ status: 400 });
            } finally {
                await legacy.stop();
            }
        }
    );

    it.each(["createRule", "updateRule", "deleteRule"] as const)(
        "rejects startup after adopting a database with permissive %s without rewriting its records or rules",
        async (rule) => {
            const legacy = await startPocketBase(false);

            try {
                const collection = await legacy.client.collections.create({
                    fields: [
                        {
                            max: 100,
                            name: "track_id",
                            required: true,
                            type: "text",
                        },
                        ...["likes", "dislikes", "listens"].map((name) => ({
                            min: 0,
                            name,
                            type: "number",
                        })),
                    ],
                    indexes: [
                        "CREATE UNIQUE INDEX idx_track_stats_track_id ON track_stats (track_id)",
                    ],
                    name: "track_stats",
                    [rule]: "",
                    type: "base",
                });
                const record = await legacy.client
                    .collection("track_stats")
                    .create({ likes: 3, track_id: "retained" });

                await legacy.restart();

                const adopted =
                    await legacy.client.collections.getOne("songStats");

                expect(adopted.id).toBe(collection.id);
                expect(adopted[rule]).toBe("");
                expect(
                    await legacy.client
                        .collection("songStats")
                        .getOne(record.id)
                ).toMatchObject({ likes: 3, songId: "retained" });

                const parsed = ApiConfig.parse({
                    POCKETBASE_SUPERUSER_EMAIL: legacy.credentials.email,
                    POCKETBASE_SUPERUSER_PASSWORD: legacy.credentials.password,
                    POCKETBASE_URL: legacy.url,
                });

                if (parsed.isErr) {
                    throw new Error("Invalid test configuration");
                }

                const server = new ApiServer(
                    { ...parsed.value, metricsPort: 0, port: 0 },
                    createLogger("beets-api", { write: () => {} })
                );

                try {
                    const result = await server.start();

                    expect(result.isErr).toBe(true);

                    if (result.isErr) {
                        expect(result.error.kind).toBe("unsupported-schema");
                    }
                } finally {
                    await server.stop();
                }

                // Startup rejects the posture without silently modifying adopted permissions.
                expect(
                    (await legacy.client.collections.getOne("songStats"))[rule]
                ).toBe("");
            } finally {
                await legacy.stop();
            }
        }
    );
});
