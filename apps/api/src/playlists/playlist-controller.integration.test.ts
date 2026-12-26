import type { Playlist } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { describe, beforeAll, expect, it } from "vitest";
import { StationSnapshotFactory } from "../../test/factories/index.js";
import {
    putDocument,
    setUpTestApi,
} from "../../test/support/set-up-test-api.js";

const api = setUpTestApi();

let base: string;

const token = "local-station-authoring-test";

const snapshot = StationSnapshotFactory.build();

const playlist: Playlist = { ...snapshot.playlist, id: "playlist0000002" };

describe("PlaylistController", () => {
    beforeAll(async () => {
        await api.createSongs(snapshot.songs);

        base = await api.start({ songWriteToken: token });
    }, 15000);

    function save(
        path: string,
        body: unknown,
        authoringToken = token,
        origin = base
    ) {
        return putDocument(origin + path, body, authoringToken);
    }

    it("requires the authoring token for playlist writes", async () => {
        expect(
            (await save(ApiRoutes.savePlaylist(playlist.id), playlist, "wrong"))
                .status
        ).toBe(401);

        const disabled = await api.start();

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
        expect(await api.client.collection("playlists").getFullList()).toEqual(
            []
        );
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
            (await api.client.collection("playlists").getOne(playlist.id))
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

        const saved = await api.client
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
