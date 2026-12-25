import type { Song } from "@beets/common";
import type Result from "true-myth/result";
import { SongDocument } from "@beets/common";
import { isEmpty } from "lodash-es";
import { err, ok } from "true-myth/result";
import Task, { fromResult } from "true-myth/task";
import type {
    ISampleStore,
    SampleStorageError,
} from "../samples/sample-store.js";
import type {
    CreateSongResult,
    ISongStore,
    SongStorageError,
} from "./song-store.js";

interface ISongService {
    get(id: unknown): Task<Song, GetSongError>;
    list(): Task<Song[], ListSongsError>;
    upsert(
        id: unknown,
        input: unknown
    ): Task<CreateSongResult, CreateSongError>;
}

type CreateSongError =
    SampleStorageError | SongStorageError | SongValidationError;

type GetSongError = SongStorageError | SongValidationError;

type ListSongsError = SongStorageError;

type SongValidationError = { kind: "invalid-song"; message: string };

class SongService implements ISongService {
    constructor(
        readonly store: ISongStore,
        readonly samples: ISampleStore
    ) {}

    get(id: unknown): Task<Song, GetSongError> {
        return SongDocument.validId(id)
            ? this.store.get(id)
            : Task.reject({ kind: "invalid-song", message: "Invalid song ID" });
    }

    list(): Task<Song[], ListSongsError> {
        return this.store.list();
    }

    upsert(
        id: unknown,
        input: unknown
    ): Task<CreateSongResult, CreateSongError> {
        let song: Song;

        try {
            song = SongDocument.parse(input);

            if (song.id !== id) {
                throw new Error("Song ID does not match the request path");
            }
        } catch (error) {
            return Task.reject({
                kind: "invalid-song",
                message:
                    error instanceof Error ? error.message : "Invalid song",
            });
        }

        return this.samples
            .getDurations(SongDocument.sampleIds(song.definition))
            .andThen((durations) =>
                fromResult(this.#validateSamples(song, durations)).andThen(() =>
                    this.store.upsert(song)
                )
            );
    }

    #validateSamples(
        song: Song,
        durations: ReadonlyMap<string, number>
    ): Result<void, SongValidationError> {
        const missing = SongDocument.sampleIds(song.definition).filter(
            (id) => !durations.has(id)
        );

        if (!isEmpty(missing)) {
            return err({
                kind: "invalid-song",
                message: `Missing samples: ${missing.join(", ")}`,
            });
        }

        for (const layer of song.definition.layers) {
            for (const event of layer.events) {
                const duration = durations.get(event.sampleId);
                const end = event.offsetSeconds + (event.durationSeconds ?? 0);

                if (
                    duration == null ||
                    event.offsetSeconds >= duration ||
                    end > duration + 0.001
                ) {
                    return err({
                        kind: "invalid-song",
                        message: `Event ${event.id} exceeds its sample's source region`,
                    });
                }
            }
        }

        return ok(undefined);
    }
}

export { SongService };
export type { CreateSongError, GetSongError, ISongService, ListSongsError };
