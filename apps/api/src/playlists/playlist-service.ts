import type { Playlist } from "@beets/common";
import { PlaylistDocument } from "@beets/common";
import { uniq } from "lodash-es";
import Task from "true-myth/task";
import type { ISongStore } from "../songs/song-store.js";
import type {
    CreatePlaylistResult,
    IPlaylistStore,
    PlaylistStorageError,
} from "./playlist-store.js";

interface IPlaylistService {
    list(): Task<Playlist[], ListPlaylistsError>;
    upsert(
        id: unknown,
        input: unknown
    ): Task<CreatePlaylistResult, CreatePlaylistError>;
}

type ListPlaylistsError = PlaylistStorageError;

type CreatePlaylistError =
    { kind: "invalid-playlist"; message: string } | PlaylistStorageError;

class PlaylistService implements IPlaylistService {
    constructor(
        readonly store: IPlaylistStore,
        readonly songs: ISongStore
    ) {}

    list(): Task<Playlist[], ListPlaylistsError> {
        return this.store.list();
    }

    upsert(
        id: unknown,
        input: unknown
    ): Task<CreatePlaylistResult, CreatePlaylistError> {
        let playlist: Playlist;

        try {
            playlist = PlaylistDocument.parse(input);

            if (playlist.id !== id) {
                throw new Error("Playlist ID does not match request path");
            }
        } catch (cause) {
            return Task.reject({
                kind: "invalid-playlist",
                message:
                    cause instanceof Error ? cause.message : "Invalid playlist",
            });
        }

        const songIds = uniq(playlist.songIds);

        return this.songs
            .getMany(songIds)
            .mapRejected((error): CreatePlaylistError => {
                if (error.kind === "invalid-record") {
                    return {
                        kind: "invalid-playlist",
                        message: `Song ${error.recordId ?? songIds[0]} has an invalid definition`,
                    };
                }

                return error;
            })
            .andThen((songs) => {
                const missing = songIds.find((songId) => !songs.has(songId));

                if (missing != null) {
                    return Task.reject<
                        CreatePlaylistResult,
                        CreatePlaylistError
                    >({
                        kind: "invalid-playlist",
                        message: `Song ${missing} does not exist`,
                    });
                }

                return this.store.upsert(playlist);
            });
    }
}

export { PlaylistService };
export type { CreatePlaylistError, IPlaylistService, ListPlaylistsError };
