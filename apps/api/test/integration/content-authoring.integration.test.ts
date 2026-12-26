import type { Playlist, StationSnapshot } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { once } from "node:events";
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

const token = "local-station-authoring-test";

const snapshot = StationSnapshotFactory.build();

const playlist: Playlist = { ...snapshot.playlist, id: "playlist0000002" };

const station = {
    ...snapshot.station,
    id: "station00000002",
    playlistId: playlist.id,
    slug: "authoring",
};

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

describe("SongController, PlaylistController and StationController", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();

        for (const song of new Map(
            snapshot.songs.map((entry) => [entry.id, entry])
        ).values()) {
            await fixture.client.collection("songs").create(song);
        }

        await fixture.client.collection("playlists").create(playlist);
        await fixture.client
            .collection("stations")
            .create({ ...station, playlist: playlist.id });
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

    it("exposes saved reordering immediately to admin reads while keeping the running broadcast consistent until restart", async () => {
        // Capture the running broadcast before editing its persisted content.
        const initial: StationSnapshot = await fetch(
            base + ApiRoutes.station(station.slug)
        ).then((response) => response.json());

        expect(initial.playlist.songIds).toEqual(playlist.songIds);

        const order = [...playlist.songIds].reverse();

        order.push(snapshot.songs[1].id);
        expect(
            (
                await save(ApiRoutes.savePlaylist(playlist.id), {
                    ...playlist,
                    songIds: order,
                })
            ).status
        ).toBe(200);

        const changed = { ...station, epochMs: Date.now() - 1000 };

        expect(
            (await save(ApiRoutes.saveStation(station.id), changed)).status
        ).toBe(200);

        const listed: Playlist[] = await fetch(base + ApiRoutes.Playlists).then(
            (response) => response.json()
        );

        expect(listed[0].songIds).toEqual(order);

        const running = await fetch(
            base + ApiRoutes.station(station.slug)
        ).then((response) => response.json());

        expect(running.playlist.songIds).toEqual(playlist.songIds);
        expect(running.station.epochMs).toBe(station.epochMs);

        const restarted = await app(token);
        const active = await fetch(
            restarted + ApiRoutes.station(station.id)
        ).then((response) => response.json());

        expect(active.playlist.songIds).toEqual(order);
        expect(active.station.epochMs).toBe(changed.epochMs);
        expect(
            (
                await save(ApiRoutes.savePlaylist(playlist.id), {
                    ...playlist,
                    songIds: [],
                })
            ).status
        ).toBe(200);
    });
});
