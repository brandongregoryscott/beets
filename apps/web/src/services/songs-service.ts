import type { Song } from "@beets/common";
import { ApiRoutes, SongDocument } from "@beets/common";
import { Request } from "./request";

class SongsService {
    static async list(signal?: AbortSignal): Promise<Song[]> {
        const input = await Request.get({ path: ApiRoutes.Songs, signal });

        if (!Array.isArray(input)) {
            throw new Error("Invalid songs response");
        }

        return input.map((song) => SongDocument.parse(song));
    }

    static async load(id: string, signal?: AbortSignal): Promise<Song> {
        return SongDocument.parse(
            await Request.get({ path: ApiRoutes.song(id), signal })
        );
    }

    static async save(song: Song, token: string): Promise<Song> {
        SongDocument.parse(song);

        return SongDocument.parse(
            await Request.put({
                body: song,
                path: ApiRoutes.saveSong(song.id),
                token,
            })
        );
    }
}

class SongMissingError extends Error {}

export { SongMissingError, SongsService };
