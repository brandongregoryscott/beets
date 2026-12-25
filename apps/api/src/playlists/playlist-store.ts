import type { Playlist } from "@beets/common";
import type PocketBase from "pocketbase";
import type Task from "true-myth/task";
import { PlaylistDocument } from "@beets/common";
import type { StorageError } from "../storage/storage-request.js";
import { StorageRequest } from "../storage/storage-request.js";

interface IPlaylistStore {
    get(id: string): Task<Playlist, PlaylistStorageError>;
    list(): Task<Playlist[], PlaylistStorageError>;
    upsert(
        playlist: Playlist
    ): Task<CreatePlaylistResult, PlaylistStorageError>;
}

type PlaylistStorageError = StorageError;

type CreatePlaylistResult = { created: boolean; playlist: Playlist };

const PLAYLISTS_COLLECTION = "playlists";

class PlaylistStore implements IPlaylistStore {
    constructor(readonly client: PocketBase) {}

    get(id: string): Task<Playlist, PlaylistStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(PLAYLISTS_COLLECTION)
                .getOne(id, { requestKey: null })
        ).andThen((record) =>
            StorageRequest.decode(() => PlaylistDocument.parse(record))
        );
    }

    list(): Task<Playlist[], PlaylistStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(PLAYLISTS_COLLECTION)
                .getFullList({ requestKey: null, sort: "name" })
        ).andThen((records) =>
            StorageRequest.decode(() =>
                records.map((record) => PlaylistDocument.parse(record))
            )
        );
    }

    upsert(
        playlist: Playlist
    ): Task<CreatePlaylistResult, PlaylistStorageError> {
        return StorageRequest.upsert(
            this.client,
            PLAYLISTS_COLLECTION,
            playlist.id,
            {
                name: playlist.name,
                songIds: playlist.songIds,
            }
        ).map((created) => ({ created, playlist }));
    }
}

export { PlaylistStore };
export type { CreatePlaylistResult, IPlaylistStore, PlaylistStorageError };
