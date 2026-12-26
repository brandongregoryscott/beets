import type { Song } from "@beets/common";
import type Result from "true-myth/result";
import { SongDocument } from "@beets/common";
import { Inject, Injectable } from "@nestjs/common";
import { isEmpty } from "lodash-es";
import { err, ok } from "true-myth/result";
import Task, { fromResult } from "true-myth/task";
import type { SampleStorageError } from "../samples/sample-store.js";
import type { CreateSongResult, SongStorageError } from "./song-store.js";
import { SampleStore } from "../samples/sample-store.js";
import { SongStore } from "./song-store.js";

type CreateSongError =
    SampleStorageError | SongStorageError | SongValidationError;

type GetSongError = SongStorageError | SongValidationError;

type ListSongsError = SongStorageError;

type SongValidationError = { kind: "invalid-song"; message: string };

@Injectable()
class SongService {
    constructor(
        @Inject(SongStore) readonly store: SongStore,
        @Inject(SampleStore) readonly samples: SampleStore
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

                if (
                    duration == null ||
                    !SongDocument.eventFitsSample(event, duration)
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
export type { CreateSongError, GetSongError, ListSongsError };
