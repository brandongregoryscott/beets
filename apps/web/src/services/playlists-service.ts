import type { Playlist } from "@beets/common";
import { ApiRoutes, PlaylistDocument } from "@beets/common";
import { Request } from "./request";

class PlaylistsService {
    static async list(signal?: AbortSignal): Promise<Playlist[]> {
        const input = await Request.get({ path: ApiRoutes.Playlists, signal });

        if (!Array.isArray(input)) {
            throw new Error("Invalid playlists response");
        }

        return input.map((playlist) => PlaylistDocument.parse(playlist));
    }

    static async save(playlist: Playlist, token: string): Promise<Playlist> {
        PlaylistDocument.parse(playlist);

        return PlaylistDocument.parse(
            await Request.put({
                body: playlist,
                path: ApiRoutes.savePlaylist(playlist.id),
                token,
            })
        );
    }
}

export { PlaylistsService };
