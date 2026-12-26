import type { Playlist } from "@beets/common";
import type { Response } from "express";
import { ApiRoutes } from "@beets/common";
import {
    Body,
    Controller,
    Get,
    Header,
    Inject,
    Param,
    Put,
    Res,
} from "@nestjs/common";
import type { ErrorResponses } from "../controllers/controller-result.js";
import type {
    IPlaylistService,
    CreatePlaylistError,
    ListPlaylistsError,
} from "./playlist-service.js";
import { AuthoringDocument } from "../content-authoring/authoring-document.js";
import { ControllerResult } from "../controllers/controller-result.js";
import { PlaylistService } from "./playlist-service.js";

const LIST_PLAYLISTS_ERRORS = {
    "not-found": { message: "Playlists not found", status: 404 },
    rejected: { message: "Could not read Playlists.", status: 400 },
    "storage-unavailable": { message: "Playlists unavailable", status: 503 },
} satisfies ErrorResponses<ListPlaylistsError>;

const CREATE_PLAYLIST_ERRORS = {
    "invalid-playlist": { message: "Invalid playlist", status: 400 },
    "not-found": { message: "Playlist not found", status: 404 },
    rejected: {
        message: "Could not create or update Playlist. Check Song references.",
        status: 400,
    },
    "storage-unavailable": { message: "Playlist unavailable", status: 503 },
} satisfies ErrorResponses<CreatePlaylistError>;

@Controller()
class PlaylistController {
    constructor(@Inject(PlaylistService) readonly service: IPlaylistService) {}

    @Get(ApiRoutes.Playlists)
    @Header("Cache-Control", "no-store")
    async list(): Promise<Playlist[]> {
        return ControllerResult.unwrap(
            await this.service.list(),
            LIST_PLAYLISTS_ERRORS
        );
    }

    @Put(ApiRoutes.SavePlaylist)
    @Header("Cache-Control", "no-store")
    @AuthoringDocument({
        invalidJson: "Invalid authoring JSON",
        limit: "1mb",
        tooLarge: "Authoring document exceeds 1 MB",
    })
    async upsert(
        @Param("playlistId") playlistId: string,
        @Body() body: unknown,
        @Res({ passthrough: true }) response: Response
    ): Promise<Playlist> {
        const result = ControllerResult.unwrap(
            await this.service.upsert(playlistId, body),
            CREATE_PLAYLIST_ERRORS
        );

        response.status(result.created ? 201 : 200);

        return result.playlist;
    }
}

export { PlaylistController };
