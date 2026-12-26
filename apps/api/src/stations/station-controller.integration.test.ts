import type { StationPosition, StationSnapshot } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import {
    PlaylistFactory,
    SampleFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
    StationFactory,
} from "@beets/common/testing";
import { describe, beforeAll, expect, it } from "vitest";
import { StationSnapshotFactory } from "../../test/factories/index.js";
import { setUpTestApi } from "../../test/support/set-up-test-api.js";

const api = setUpTestApi();

let base: string;

const token = "local-station-authoring-test";

const authoringStation = StationSnapshotFactory.build().station;

describe("StationController", () => {
    beforeAll(async () => {
        const snapshot = StationSnapshotFactory.build();

        await api.createSongs(snapshot.songs);
        await api.client.collection("playlists").create(snapshot.playlist);
        await api.client.collection("stations").create({
            ...snapshot.station,
            playlist: snapshot.station.playlistId,
        });
        base = await api.start({ songWriteToken: token });
    }, 15000);

    it("serves database playlists in order and computes shared current-song timestamps", async () => {
        const snapshot: StationSnapshot = await fetch(
            base + ApiRoutes.station("test")
        ).then((response) => response.json());

        expect(snapshot).toEqual(StationSnapshotFactory.build());

        const current: StationPosition = await fetch(
            base + ApiRoutes.stationPosition("test")
        ).then((response) => response.json());
        const { position } = current;

        expect(position).not.toBeNull();

        if (position == null) {
            throw new Error("Missing current slot");
        }

        expect(position.songId).toBe(
            snapshot.playlist.songIds[position.playlistIndex]
        );
        expect(current.serverNowMs).toBeGreaterThanOrEqual(position.startsAtMs);
        expect(current.serverNowMs).toBeLessThan(position.endsAtMs);

        const song = snapshot.songs[position.playlistIndex];

        expect(position.endsAtMs - position.startsAtMs).toBeCloseTo(
            ((song.definition.lengthBeats * 60) / song.definition.bpm) * 1000,
            2
        );

        const listed = await fetch(base + ApiRoutes.Stations).then((response) =>
            response.json()
        );

        expect(listed).toEqual([snapshot.station]);
    });

    it("keeps a consistent playlist across slug and ID requests until the API restarts", async () => {
        const before = await fetch(base + ApiRoutes.station("test")).then(
            (response) => response.json()
        );

        await api.client
            .collection("playlists")
            .update(before.playlist.id, { songIds: [] });
        expect(
            await fetch(base + ApiRoutes.station(before.station.id)).then(
                (response) => response.json()
            )
        ).toEqual(before);

        const restarted = await api.start();
        const empty: StationSnapshot = await fetch(
            restarted + ApiRoutes.station("test")
        ).then((response) => response.json());

        expect(empty.songs).toEqual([]);
        expect(empty.station.epochMs).toBe(before.station.epochMs);

        const timing: StationPosition = await fetch(
            restarted + ApiRoutes.stationPosition("test")
        ).then((response) => response.json());

        expect(timing.position).toBeNull();
        // Restore the database without mutating either running API's snapshot.
        await api.client
            .collection("playlists")
            .update(before.playlist.id, { songIds: before.playlist.songIds });
    });

    it("resumes the same persisted rotation after an API restart", async () => {
        const restarted = await api.start();
        const snapshot = StationSnapshotFactory.build();
        const timing: StationPosition = await fetch(
            restarted + ApiRoutes.stationPosition("test")
        ).then((response) => response.json());
        const elapsed = (timing.serverNowMs - snapshot.station.epochMs) % 14000;
        const laterSlot = elapsed < 10000 ? 1 : 2;
        const index = elapsed < 4000 ? 0 : laterSlot;

        expect(timing.position?.playlistIndex).toBe(index);
        expect(timing.position?.songId).toBe(snapshot.playlist.songIds[index]);
    });

    it("returns explicit errors for invalid identifiers and unknown stations", async () => {
        expect((await fetch(base + ApiRoutes.station("unknown"))).status).toBe(
            404
        );
        expect(
            (await fetch(base + ApiRoutes.stationPosition("bad!"))).status
        ).toBe(400);
    });

    function saveStation(
        body: unknown,
        authoringToken = token,
        origin = base,
        id = authoringStation.id
    ) {
        return fetch(origin + ApiRoutes.saveStation(id), {
            body: JSON.stringify(body),
            headers: {
                Authorization: `Bearer ${authoringToken}`,
                "Content-Type": "application/json",
            },
            method: "PUT",
        });
    }

    it("requires the authoring token for station writes", async () => {
        expect((await saveStation(authoringStation, "wrong")).status).toBe(401);

        const disabled = await api.start();

        expect(
            (await saveStation(authoringStation, token, disabled)).status
        ).toBe(403);
        expect(
            (
                await api.client
                    .collection("stations")
                    .getOne(authoringStation.id)
            ).epochMs
        ).toBe(authoringStation.epochMs);
    });

    it("creates a station referencing an existing playlist", async () => {
        const station = {
            ...authoringStation,
            id: "station00000002",
            slug: "authoring",
        };
        const created = await saveStation(station, token, base, station.id);

        expect(created.status).toBe(201);
        expect(await created.json()).toEqual(station);

        const loaded: StationSnapshot = await fetch(
            base + ApiRoutes.station(station.slug)
        ).then((response) => response.json());

        expect(loaded.playlist.songIds).toEqual(
            StationSnapshotFactory.build().playlist.songIds
        );
        expect(loaded.songs.map((song) => song.id)).toEqual(
            loaded.playlist.songIds
        );
    });

    it("rejects mismatched IDs, future epochs, missing playlists and duplicate slugs", async () => {
        expect(
            (await saveStation({ ...authoringStation, id: "station00000003" }))
                .status
        ).toBe(400);
        expect(
            (
                await saveStation({
                    ...authoringStation,
                    epochMs: Date.now() + 60000,
                })
            ).status
        ).toBe(400);
        expect(
            (
                await saveStation(
                    {
                        ...authoringStation,
                        id: "station00000003",
                        playlistId: "missing00000001",
                    },
                    token,
                    base,
                    "station00000003"
                )
            ).status
        ).toBe(404);
        expect(
            (
                await saveStation(
                    { ...authoringStation, id: "station00000003" },
                    token,
                    base,
                    "station00000003"
                )
            ).status
        ).toBe(400);
        await expect(
            api.client.collection("stations").getOne("station00000003")
        ).rejects.toMatchObject({ status: 404 });
    });

    it("returns useful errors for malformed and oversized station JSON", async () => {
        const request = (body: string) =>
            fetch(base + ApiRoutes.saveStation(authoringStation.id), {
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
    });

    it("ignores unrelated malformed Samples and preserves cached snapshots while fresh loads reject broken references", async () => {
        const sample = SampleFactory.build({ id: "sample000000004" });

        const audio = () =>
            new File([new Uint8Array([0xff, 0xfb, 0x90, 0x00])], "kick.mp3", {
                type: "audio/mpeg",
            });

        await api.client.collection("samples").create({
            audio: audio(),
            id: sample.id,
            metadata: sample.metadata,
            name: sample.name,
        });
        await api.client.collection("samples").create({
            audio: audio(),
            metadata: { duration: -1 },
            name: "unrelated-invalid",
        });

        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build({ sampleId: sample.id }),
                        ],
                    }),
                ],
            },
            id: "song00000000004",
        });
        const playlist = PlaylistFactory.build({
            id: "playlist0000004",
            songIds: [song.id, song.id],
        });
        const station = StationFactory.build({
            id: "station00000004",
            playlistId: playlist.id,
            slug: "referenced-samples",
        });

        await api.client.collection("songs").create(song);
        await api.client.collection("playlists").create(playlist);
        await api.client
            .collection("stations")
            .create({ ...station, playlist: playlist.id });

        const snapshot = await fetch(base + ApiRoutes.station(station.slug));

        expect(snapshot.status).toBe(200);

        const expected = {
            playlist,
            samples: [sample],
            songs: [song, song],
            station,
        };

        expect(await snapshot.json()).toEqual(expected);

        await api.client
            .collection("samples")
            .update(sample.id, { metadata: { duration: -1 } });

        const malformed = await api.start();

        expect(
            (await fetch(malformed + ApiRoutes.station(station.slug))).status
        ).toBe(503);
        // The active broadcast keeps the validated snapshot it already loaded.
        expect(
            await fetch(base + ApiRoutes.station(station.slug)).then(
                (response) => response.json()
            )
        ).toEqual(expected);

        await api.client.collection("samples").delete(sample.id);

        const missing = await api.start();

        expect(
            (await fetch(missing + ApiRoutes.station(station.slug))).status
        ).toBe(503);
    });
});
