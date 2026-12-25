import type { Playlist } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { once } from "node:events";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { StationSnapshotFactory } from "../../test/factories/index.js";
import { createApp } from "../app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

const runtimes: Awaited<ReturnType<typeof createApp>>[] = [];

const servers: ReturnType<
    Awaited<ReturnType<typeof createApp>>["app"]["listen"]
>[] = [];

let base: string;

const token = "local-station-authoring-test";

const snapshot = StationSnapshotFactory.build();

const playlist: Playlist = { ...snapshot.playlist, id: "playlist0000002" };

async function app(writeToken?: string) {
    const runtime = await createApp(fixture.client, () => {}, undefined, {
        songWriteToken: writeToken,
    });

    runtimes.push(runtime);

    const server = runtime.app.listen(0, "127.0.0.1");

    servers.push(server);
    await once(server, "listening");

    const address = server.address();

    if (address == null || isString(address)) {
        throw new Error("Missing HTTP port");
    }

    return `http://127.0.0.1:${address.port}`;
}

describe("PlaylistController", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();

        for (const song of new Map(
            snapshot.songs.map((entry) => [entry.id, entry])
        ).values()) {
            await fixture.client.collection("songs").create(song);
        }

        base = await app(token);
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

    function save(
        path: string,
        body: unknown,
        authoringToken = token,
        origin = base
    ) {
        return fetch(origin + path, {
            body: JSON.stringify(body),
            headers: {
                Authorization: `Bearer ${authoringToken}`,
                "Content-Type": "application/json",
            },
            method: "PUT",
        });
    }

    it("requires the authoring token for playlist writes", async () => {
        expect(
            (await save(ApiRoutes.savePlaylist(playlist.id), playlist, "wrong"))
                .status
        ).toBe(401);

        const disabled = await app();

        expect(
            (
                await save(
                    ApiRoutes.savePlaylist(playlist.id),
                    playlist,
                    token,
                    disabled
                )
            ).status
        ).toBe(403);
        expect(
            await fixture.client.collection("playlists").getFullList()
        ).toEqual([]);
    });

    it("creates a playlist and preserves repeated song positions", async () => {
        const created = await save(
            ApiRoutes.savePlaylist(playlist.id),
            playlist
        );

        expect(created.status).toBe(201);
        expect(await created.json()).toEqual(playlist);
        expect(
            await fetch(base + ApiRoutes.Playlists).then((response) =>
                response.json()
            )
        ).toEqual([playlist]);
        expect(
            (await fixture.client.collection("playlists").getOne(playlist.id))
                .songIds
        ).toEqual(playlist.songIds);
    });

    it("rejects unknown song references and mismatched IDs without changing saved content", async () => {
        expect(
            (
                await save(ApiRoutes.savePlaylist(playlist.id), {
                    ...playlist,
                    songIds: ["missing00000001"],
                })
            ).status
        ).toBe(400);
        expect(
            (
                await save(ApiRoutes.savePlaylist(playlist.id), {
                    ...playlist,
                    id: "playlist0000003",
                })
            ).status
        ).toBe(400);

        const saved = await fixture.client
            .collection("playlists")
            .getOne(playlist.id);

        expect(saved.songIds).toEqual(playlist.songIds);
    });

    it.each([ApiRoutes.savePlaylist(playlist.id)])(
        "returns useful errors for malformed and oversized JSON at %s",
        async (path) => {
            const request = (body: string) =>
                fetch(base + path, {
                    body,
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    method: "PUT",
                });

            const malformed = await request("{");

            expect(malformed.status).toBe(400);
            expect(await malformed.json()).toEqual({
                error: "Invalid authoring JSON",
            });

            const oversized = await request(
                JSON.stringify({ padding: "x".repeat(1100000) })
            );

            expect(oversized.status).toBe(413);
            expect(await oversized.json()).toEqual({
                error: "Authoring document exceeds 1 MB",
            });
        }
    );
});
