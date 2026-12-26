import type { StationSnapshot } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { createApp } from "../../src/app.js";
import { StationSnapshotFactory } from "../factories/index.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

const runtimes: Awaited<ReturnType<typeof createApp>>[] = [];

const servers: ReturnType<
    Awaited<ReturnType<typeof createApp>>["app"]["listen"]
>[] = [];

let base: string;

async function app(): Promise<string> {
    const runtime = await createApp(fixture.client, (error) => {
        throw error;
    });

    runtimes.push(runtime);

    const server = runtime.app.listen(0, "127.0.0.1");

    servers.push(server);
    await once(server, "listening");

    const address = server.address();

    if (address == null || isString(address)) {
        throw new Error("Missing server port");
    }

    return `http://127.0.0.1:${address.port}`;
}

describe("beets configure-station", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();

        const snapshot = StationSnapshotFactory.build();
        const byId = new Map(snapshot.songs.map((song) => [song.id, song]));

        for (const song of byId.values()) {
            await fixture.client.collection("songs").create(song);
        }

        await fixture.client.collection("playlists").create(snapshot.playlist);
        await fixture.client.collection("stations").create({
            ...snapshot.station,
            playlist: snapshot.station.playlistId,
        });
        base = await app();
    }, 15000);

    afterAll(async () => {
        for (const runtime of runtimes) {
            await runtime.stop();
        }

        for (const server of servers) {
            server.closeAllConnections();
            await new Promise<void>((resolve, reject) =>
                server.close((error) =>
                    error != null ? reject(error) : resolve()
                )
            );
        }

        await fixture?.stop();
    });

    it("configures an ordered playlist through the CLI without importing existing content", async () => {
        const snapshot = StationSnapshotFactory.build();
        const epochMs = 1_700_000_100_000;
        const result = await promisify(execFile)(
            process.execPath,
            [
                resolve(
                    import.meta.dirname,
                    "../../../../packages/scripts/bin/run.js"
                ),
                "configure-station",
                "--slug",
                "fresh",
                "--name",
                "Fresh station",
                "--songs",
                [...snapshot.playlist.songIds].reverse().join(","),
                "--epoch-ms",
                String(epochMs),
            ],
            {
                cwd: resolve(import.meta.dirname, "../.."),
                env: {
                    ...process.env,
                    POCKETBASE_SUPERUSER_EMAIL: fixture.credentials.email,
                    POCKETBASE_SUPERUSER_PASSWORD: fixture.credentials.password,
                    POCKETBASE_URL: fixture.url,
                },
            }
        );

        expect(result.stdout).toContain("/station/fresh");

        const loaded: StationSnapshot = await fetch(
            base + ApiRoutes.station("fresh")
        ).then((response) => response.json());

        expect(loaded.playlist.songIds).toEqual(
            [...snapshot.playlist.songIds].reverse()
        );
        expect(loaded.station.epochMs).toBe(epochMs);
    });
});
