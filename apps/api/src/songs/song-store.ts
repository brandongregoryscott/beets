import type { Song } from "@beets/common";
import type PocketBase from "pocketbase";
import type { RecordModel } from "pocketbase";
import { SongDocument } from "@beets/common";
import Task from "true-myth/task";
import type { StorageError } from "../storage/storage-request.js";
import { StorageRequest } from "../storage/storage-request.js";

interface ISongStore {
    get(id: string): Task<Song, SongStorageError>;
    getMany(ids: readonly string[]): Task<Map<string, Song>, SongStorageError>;
    list(): Task<Song[], SongStorageError>;
    upsert(song: Song): Task<CreateSongResult, SongStorageError>;
}

type SongStorageError = { recordId?: string } & StorageError;

type CreateSongResult = { created: boolean; song: Song };

const SONGS_COLLECTION = "songs";

class SongStore implements ISongStore {
    constructor(readonly client: PocketBase) {}

    get(id: string): Task<Song, SongStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(SONGS_COLLECTION)
                .getOne(id, { requestKey: null })
        ).andThen((record) =>
            StorageRequest.decode(() => this.#decode(record))
        );
    }

    getMany(ids: readonly string[]): Task<Map<string, Song>, SongStorageError> {
        return StorageRequest.getByIds(
            this.client,
            SONGS_COLLECTION,
            ids
        ).andThen((records) => {
            const songs = new Map<string, Song>();

            for (const record of records) {
                try {
                    songs.set(record.id, this.#decode(record));
                } catch (cause) {
                    return Task.reject<Map<string, Song>, SongStorageError>({
                        cause,
                        kind: "invalid-record",
                        recordId: record.id,
                    });
                }
            }

            return Task.resolve<Map<string, Song>, SongStorageError>(songs);
        });
    }

    list(): Task<Song[], SongStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(SONGS_COLLECTION)
                .getFullList({ requestKey: null, sort: "title" })
        ).andThen((records) =>
            StorageRequest.decode(() =>
                records.map((record) => this.#decode(record))
            )
        );
    }

    upsert(song: Song): Task<CreateSongResult, SongStorageError> {
        return StorageRequest.upsert(this.client, SONGS_COLLECTION, song.id, {
            definition: song.definition,
            samples: SongDocument.sampleIds(song.definition),
            title: song.title,
        }).map((created) => ({ created, song }));
    }

    #decode(record: RecordModel): Song {
        return SongDocument.parse({
            definition: record.definition,
            id: record.id,
            title: record.title,
        });
    }
}

export { SongStore };
export type { CreateSongResult, ISongStore, SongStorageError };
