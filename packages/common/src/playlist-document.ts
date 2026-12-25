import { isEmpty, isString } from "lodash-es";
import type { Playlist } from "./types/playlist.js";
import { SongDocument } from "./song-document.js";

class PlaylistDocument {
    static parse(input: unknown): Playlist {
        if (
            input == null ||
            typeof input !== "object" ||
            !("id" in input) ||
            !SongDocument.validId(input.id) ||
            !("name" in input) ||
            !isString(input.name) ||
            isEmpty(input.name.trim()) ||
            input.name.length > 200 ||
            !("songIds" in input) ||
            !Array.isArray(input.songIds) ||
            input.songIds.length > 10000 ||
            !input.songIds.every((id) => SongDocument.validId(id))
        ) {
            throw new Error("Provide a playlist name and valid saved song IDs");
        }

        return { id: input.id, name: input.name, songIds: input.songIds };
    }
}

export { PlaylistDocument };
