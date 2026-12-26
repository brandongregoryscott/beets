import type { Playlist } from "@beets/common";
import {
    SampleFactory,
    SongAmbienceFactory,
    SongFactory,
    StationSnapshotFactory,
} from "@beets/common/testing";
import Task from "true-myth/task";
import { describe, expect, it, vi } from "vitest";
import type { PlaylistStorageError } from "../playlists/playlist-store.js";
import {
    MockPlaylistStore,
    MockSampleStore,
    MockSongStore,
    MockStationStore,
} from "../../test/mocks/index.js";
import { StationService } from "./station-service.js";

function dependencies(snapshot = StationSnapshotFactory.build()) {
    const store = new MockStationStore();
    const playlists = new MockPlaylistStore();

    playlists.get.mockImplementation(() => Task.resolve(snapshot.playlist));

    const samples = new MockSampleStore();

    samples.getMany.mockReturnValue(Task.resolve(new Map()));

    const songs = new MockSongStore();

    songs.getMany.mockImplementation((ids) =>
        Task.resolve(
            new Map(
                snapshot.songs
                    .filter((song) => ids.includes(song.id))
                    .map((song) => [song.id, song])
            )
        )
    );

    const service = new StationService(
        store,
        playlists,
        songs,
        samples,
        () => snapshot.station.epochMs + 10000
    );

    return { playlists, samples, service, snapshot, songs, store };
}

describe("StationService", () => {
    it("shares the in-flight snapshot across concurrent slug and ID requests", async () => {
        const { playlists, service, snapshot } = dependencies();
        const pending = Task.withResolvers<Playlist, PlaylistStorageError>();

        playlists.get.mockReturnValueOnce(pending.task);

        const bySlug = service.get(snapshot.station.slug);

        await vi.waitFor(() => expect(playlists.get).toHaveBeenCalledOnce());

        const byId = service.get(snapshot.station.id);

        pending.resolve(snapshot.playlist);

        const first = await bySlug;
        const second = await byId;

        expect(first.isOk && first.value).toEqual(snapshot);
        expect(second.isOk && second.value).toBe(first.isOk && first.value);
        expect(playlists.get).toHaveBeenCalledOnce();
    });

    it("shares a frozen snapshot across slug and ID requests after authoring writes", async () => {
        const { playlists, service, snapshot, store } = dependencies();

        const first = await service.get(snapshot.station.slug);

        playlists.get.mockReturnValue(
            Task.resolve({ ...snapshot.playlist, songIds: [] })
        );

        const updated = await service.upsert(snapshot.station.id, {
            ...snapshot.station,
            epochMs: snapshot.station.epochMs + 1000,
        });
        const second = await service.get(snapshot.station.id);

        expect(first.isOk && first.value).toEqual(snapshot);
        expect(updated.isOk).toBe(true);
        expect(second.isOk && second.value).toBe(first.isOk && first.value);
        expect(store.upsert).toHaveBeenCalledOnce();
    });

    it("retries failed loads without confusing missing content with a missing Station", async () => {
        const { playlists, service, snapshot } = dependencies();

        playlists.get.mockReturnValueOnce(Task.reject({ kind: "not-found" }));

        const failed = await service.get(snapshot.station.slug);
        const recovered = await service.get(snapshot.station.slug);

        expect(failed.isErr && failed.error.kind).toBe(
            "invalid-station-content"
        );
        expect(recovered.isOk && recovered.value).toEqual(snapshot);
        expect(playlists.get).toHaveBeenCalledTimes(2);
    });

    it("uses the persisted epoch for timing and preserves repeated playlist slots", async () => {
        const first = SongFactory.build({
            definition: { bpm: 60, layers: [], lengthBeats: 4 },
        });
        const second = SongFactory.build({
            definition: { bpm: 60, layers: [], lengthBeats: 6 },
            id: "song00000000002",
        });
        const { service, snapshot, songs } = dependencies(
            StationSnapshotFactory.build({
                playlist: { songIds: [first.id, second.id, first.id] },
                songs: [first, second],
            })
        );

        const position = await service.getPosition(snapshot.station.id);

        expect(position.isOk && position.value).toMatchObject({
            epochMs: snapshot.station.epochMs,
            position: { playlistIndex: 2, songId: snapshot.songs[0].id },
        });
        expect(songs.getMany).toHaveBeenCalledExactlyOnceWith(
            snapshot.playlist.songIds
        );
    });

    it("rejects invalid station identifiers, mismatched documents and future epochs before writes", async () => {
        const { playlists, service, snapshot, store } = dependencies();

        const invalid = await service.get("bad!");
        const mismatch = await service.upsert(
            "station00000002",
            snapshot.station
        );
        const future = await service.upsert(snapshot.station.id, {
            ...snapshot.station,
            epochMs: snapshot.station.epochMs + 10001,
        });

        expect(invalid.isErr && invalid.error.kind).toBe("invalid-station");
        expect(mismatch.isErr && mismatch.error.kind).toBe("invalid-station");
        expect(future.isErr && future.error.kind).toBe("invalid-station");
        expect(playlists.get).not.toHaveBeenCalled();
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it("loads event and ambience Samples once while preserving repeated Songs", async () => {
        const eventSample = SampleFactory.build();
        const ambienceSample = SampleFactory.build({ id: "sample000000002" });
        const first = SongFactory.build({
            definition: {
                ambience: [
                    SongAmbienceFactory.build({ sampleId: ambienceSample.id }),
                ],
            },
        });
        const second = SongFactory.build({ id: "song00000000002" });
        const { samples, service, snapshot } = dependencies(
            StationSnapshotFactory.build({
                playlist: { songIds: [first.id, second.id, first.id] },
                samples: [eventSample, ambienceSample],
                songs: [first, second],
            })
        );

        samples.getMany.mockReturnValue(
            Task.resolve(
                new Map(snapshot.samples.map((sample) => [sample.id, sample]))
            )
        );

        const result = await service.get(snapshot.station.id);

        expect(result.isOk && result.value).toEqual(snapshot);
        expect(samples.getMany).toHaveBeenCalledExactlyOnceWith([
            eventSample.id,
            ambienceSample.id,
        ]);
        expect(samples.list).not.toHaveBeenCalled();
    });

    it("loads an empty Playlist without reading the Sample library", async () => {
        const { playlists, samples, service, snapshot } = dependencies();

        playlists.get.mockReturnValue(
            Task.resolve({ ...snapshot.playlist, songIds: [] })
        );

        const result = await service.get(snapshot.station.id);

        expect(result.isOk && result.value).toEqual({
            ...snapshot,
            playlist: { ...snapshot.playlist, songIds: [] },
            samples: [],
            songs: [],
        });
        expect(samples.getMany).toHaveBeenCalledExactlyOnceWith([]);
        expect(samples.list).not.toHaveBeenCalled();
    });

    describe("positionAt", () => {
        it.each([
            [0, 0, 0, 4000],
            [2500, 0, 0, 4000],
            [4000, 1, 4000, 10000],
            [9999, 1, 4000, 10000],
            [10000, 2, 10000, 14000],
            [14000, 0, 14000, 18000],
            [18000, 1, 18000, 24000],
        ])(
            "resolves elapsed %i ms to playlist slot %i",
            (elapsed, index, starts, ends) => {
                const first = SongFactory.build({
                    definition: { bpm: 60, layers: [], lengthBeats: 4 },
                });
                const second = SongFactory.build({
                    definition: { bpm: 60, layers: [], lengthBeats: 6 },
                    id: "song00000000002",
                });
                const snapshot = StationSnapshotFactory.build({
                    playlist: { songIds: [first.id, second.id, first.id] },
                    songs: [first, second],
                });
                const { epochMs } = snapshot.station;
                const result = StationService.positionAt(
                    snapshot,
                    epochMs + elapsed
                );

                expect(result.position).toEqual({
                    endsAtMs: epochMs + ends,
                    playlistIndex: index,
                    songId: snapshot.playlist.songIds[index],
                    startsAtMs: epochMs + starts,
                });
                expect(result.serverNowMs).toBe(epochMs + elapsed);
            }
        );

        it("has no current song for empty playlists or epochs in the future", () => {
            const snapshot = StationSnapshotFactory.build();

            expect(
                StationService.positionAt(
                    snapshot,
                    snapshot.station.epochMs - 1
                ).position
            ).toBeNull();
            snapshot.songs = [];
            snapshot.playlist.songIds = [];
            expect(
                StationService.positionAt(snapshot, snapshot.station.epochMs)
                    .position
            ).toBeNull();
        });

        it("keeps fractional song durations and resumes the same position after a restart", () => {
            const snapshot = StationSnapshotFactory.build();

            snapshot.songs[0].definition.bpm = 91;

            const start = snapshot.station.epochMs;
            const duration = ((8 * 60) / 91) * 1000;

            expect(
                StationService.positionAt(snapshot, start).position?.endsAtMs
            ).toBeCloseTo(start + duration, 3);

            const now = start + 1234567;
            const persisted = JSON.parse(JSON.stringify(snapshot));

            expect(StationService.positionAt(persisted, now)).toEqual(
                StationService.positionAt(snapshot, now)
            );
        });
    });
});
