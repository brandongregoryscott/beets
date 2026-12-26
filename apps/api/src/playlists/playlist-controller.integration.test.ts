import type { Playlist } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { SongFactory, StationSnapshotFactory } from "@beets/common/testing";
import { describe, beforeAll, expect, it } from "vitest";
import {
    putDocument,
    setUpTestApi,
} from "../../test/support/set-up-test-api.js";

const api = setUpTestApi();

let base: string;

const token = "local-station-authoring-test";

const firstSong = SongFactory.build({ definition: { layers: [] } });

const secondSong = SongFactory.build({
    definition: { layers: [] },
    id: "song00000000002",
});

const snapshot = StationSnapshotFactory.build({
    playlist: { songIds: [firstSong.id, secondSong.id, firstSong.id] },
    songs: [firstSong, secondSong],
});

const playlist: Playlist = { ...snapshot.playlist, id: "playlist0000002" };

const path = ApiRoutes.savePlaylist(playlist.id);

describe("PlaylistController", () => {
    beforeAll(async () => {
        await api.createSongs(snapshot.songs);

        base = await api.start({ songWriteToken: token });
    }, 15000);

    it("requires the authoring token for playlist writes", async () => {
        const disabled = await api.start();

        const rejected = await putDocument(base + path, playlist, "wrong");
        const refused = await putDocument(disabled + path, playlist, token);

        expect(rejected.status).toBe(401);
        expect(refused.status).toBe(403);
        expect(await api.client.collection("playlists").getFullList()).toEqual(
            []
        );
    });

    it("creates and replaces a playlist, preserving order and repeats", async () => {
        const reordered = {
            ...playlist,
            songIds: [...playlist.songIds, playlist.songIds[1]].reverse(),
        };

        const created = await putDocument(base + path, playlist, token);

        expect(created.status).toBe(201);
        expect(await created.json()).toEqual(playlist);

        const replaced = await putDocument(base + path, reordered, token);

        expect(replaced.status).toBe(200);

        const listed = await fetch(base + ApiRoutes.Playlists);

        expect(await listed.json()).toEqual([reordered]);
    });

    it("returns useful errors for malformed and oversized JSON", async () => {
        const malformed = await fetch(base + path, {
            body: "{",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            method: "PUT",
        });

        expect(malformed.status).toBe(400);
        expect(await malformed.json()).toEqual({
            error: "Invalid authoring JSON",
        });

        const oversized = await putDocument(
            base + path,
            { padding: "x".repeat(1100000) },
            token
        );

        expect(oversized.status).toBe(413);
        expect(await oversized.json()).toEqual({
            error: "Authoring document exceeds 1 MB",
        });
    });
});
