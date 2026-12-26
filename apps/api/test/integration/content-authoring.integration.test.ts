import type { Playlist, StationSnapshot } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import { describe, beforeAll, expect, it } from "vitest";
import { StationSnapshotFactory } from "../factories/index.js";
import { putDocument, setUpTestApi } from "../support/set-up-test-api.js";

const api = setUpTestApi();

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

describe("SongController, PlaylistController and StationController", () => {
    beforeAll(async () => {
        await api.createSongs(snapshot.songs);

        await api.client.collection("playlists").create(playlist);
        await api.client
            .collection("stations")
            .create({ ...station, playlist: playlist.id });
        base = await api.start({ songWriteToken: token });
    }, 15000);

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
                await putDocument(
                    base + ApiRoutes.savePlaylist(playlist.id),
                    {
                        ...playlist,
                        songIds: order,
                    },
                    token
                )
            ).status
        ).toBe(200);

        const changed = { ...station, epochMs: Date.now() - 1000 };

        expect(
            (
                await putDocument(
                    base + ApiRoutes.saveStation(station.id),
                    changed,
                    token
                )
            ).status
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

        const restarted = await api.start({ songWriteToken: token });
        const active = await fetch(
            restarted + ApiRoutes.station(station.id)
        ).then((response) => response.json());

        expect(active.playlist.songIds).toEqual(order);
        expect(active.station.epochMs).toBe(changed.epochMs);
        expect(
            (
                await putDocument(
                    base + ApiRoutes.savePlaylist(playlist.id),
                    {
                        ...playlist,
                        songIds: [],
                    },
                    token
                )
            ).status
        ).toBe(200);
    });
});
