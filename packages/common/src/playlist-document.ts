import type { Playlist } from "./types/playlist.js";
import { SongDocument } from "./song-document.js";
import { Values } from "./values.js";

class PlaylistDocument {
    static parse(input: unknown): Playlist {
        if (
            !Values.isRecord(input) ||
            !SongDocument.validId(input.id) ||
            !Values.isText(input.name) ||
            input.name.length > 200 ||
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
