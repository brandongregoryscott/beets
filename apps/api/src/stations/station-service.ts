import type { Station, StationPosition, StationSnapshot } from "@beets/common";
import { ApiIdentifiers, SongDocument, StationDocument } from "@beets/common";
import { Inject, Injectable } from "@nestjs/common";
import Task from "true-myth/task";
import type {
    CreateStationResult,
    StationStorageError,
} from "./station-store.js";
import { PlaylistStore } from "../playlists/playlist-store.js";
import { SampleStore } from "../samples/sample-store.js";
import { SongStore } from "../songs/song-store.js";
import { StationClock } from "./station-clock.js";
import { StationStore } from "./station-store.js";

type ListStationsError = StationStorageError;

type GetStationError =
    | { cause: unknown; kind: "invalid-station-content" }
    | { kind: "invalid-station"; message: string }
    | StationStorageError;

type CreateStationError =
    { kind: "invalid-station"; message: string } | StationStorageError;

/** Owns the lifetime of a broadcast snapshot, independently of authoring writes. */
@Injectable()
class StationService {
    #snapshots = new Map<string, Task<StationSnapshot, GetStationError>>();

    constructor(
        @Inject(StationStore) readonly store: StationStore,
        @Inject(PlaylistStore) readonly playlists: PlaylistStore,
        @Inject(SongStore) readonly songs: SongStore,
        @Inject(SampleStore) readonly samples: SampleStore,
        readonly now: () => number = Date.now
    ) {}

    get(identifier: unknown): Task<StationSnapshot, GetStationError> {
        if (!ApiIdentifiers.isStationId(identifier)) {
            return Task.reject({
                kind: "invalid-station",
                message: "Invalid station ID",
            });
        }

        const existing = this.#snapshots.get(identifier);

        if (existing != null) {
            return existing;
        }

        const pending: Task<StationSnapshot, GetStationError> = this.store
            .get(identifier)
            .mapRejected((error): GetStationError =>
                error.kind === "invalid-record"
                    ? { cause: error.cause, kind: "invalid-station-content" }
                    : error
            )
            .andThen((station) => {
                const canonical = this.#snapshots.get(station.id);

                if (canonical != null && identifier !== station.id) {
                    return canonical;
                }

                const snapshot = this.#createSnapshot(station);

                this.#snapshots.set(station.id, snapshot);

                return snapshot.orElse((error) => {
                    if (this.#snapshots.get(station.id) === snapshot) {
                        this.#snapshots.delete(station.id);
                    }

                    return Task.reject<StationSnapshot, GetStationError>(error);
                });
            })
            .orElse((error) => {
                if (this.#snapshots.get(identifier) === pending) {
                    this.#snapshots.delete(identifier);
                }

                return Task.reject<StationSnapshot, GetStationError>(error);
            });

        this.#snapshots.set(identifier, pending);

        return pending;
    }

    getPosition(identifier: unknown): Task<StationPosition, GetStationError> {
        return this.get(identifier).map((snapshot) =>
            StationClock.getPosition(snapshot, this.now())
        );
    }

    list(): Task<Station[], ListStationsError> {
        return this.store.list();
    }

    upsert(
        id: unknown,
        input: unknown
    ): Task<CreateStationResult, CreateStationError> {
        let station: Station;

        try {
            station = StationDocument.parseStation(input);

            if (station.id !== id) {
                throw new Error("Station ID does not match request path");
            }

            if (station.epochMs > this.now()) {
                throw new Error("Station epoch cannot be in the future");
            }
        } catch (cause) {
            return Task.reject({
                kind: "invalid-station",
                message:
                    cause instanceof Error ? cause.message : "Invalid station",
            });
        }

        return this.playlists
            .get(station.playlistId)
            .andThen(() => this.store.upsert(station));
    }

    #createSnapshot(station: Station): Task<StationSnapshot, GetStationError> {
        return this.playlists
            .get(station.playlistId)
            .andThen((playlist) =>
                this.songs.getMany(playlist.songIds).andThen((songsById) => {
                    const sampleIds = new Set(
                        [...songsById.values()].flatMap((song) =>
                            SongDocument.sampleIds(song.definition)
                        )
                    );

                    return this.samples
                        .getMany([...sampleIds])
                        .andThen((samplesById) => {
                            try {
                                return Task.resolve<
                                    StationSnapshot,
                                    StationStorageError
                                >(
                                    StationDocument.parse({
                                        playlist,
                                        samples: [...samplesById.values()],
                                        songs: playlist.songIds.map((id) =>
                                            songsById.get(id)
                                        ),
                                        station,
                                    })
                                );
                            } catch (cause) {
                                return Task.reject<
                                    StationSnapshot,
                                    StationStorageError
                                >({ cause, kind: "invalid-record" });
                            }
                        });
                })
            )
            .mapRejected((error): GetStationError => {
                if (error.kind === "unexpected") {
                    return error;
                }

                return { cause: error, kind: "invalid-station-content" };
            });
    }
}

export { StationService };
export type { CreateStationError, GetStationError, ListStationsError };
