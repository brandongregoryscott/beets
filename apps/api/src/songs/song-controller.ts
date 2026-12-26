import type { Song } from "@beets/common";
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
    ISongService,
    CreateSongError,
    GetSongError,
    ListSongsError,
} from "./song-service.js";
import { AuthoringDocument } from "../content-authoring/authoring-document.js";
import { ControllerResult } from "../controllers/controller-result.js";
import { SongService } from "./song-service.js";

const LIST_SONGS_ERRORS = {
    "not-found": { message: "Song not found", status: 404 },
    rejected: { message: "Songs unavailable", status: 503 },
    "storage-unavailable": { message: "Songs unavailable", status: 503 },
} satisfies ErrorResponses<ListSongsError>;

const SONG_ERRORS = {
    ...LIST_SONGS_ERRORS,
    "invalid-song": { message: "Invalid song", status: 400 },
} satisfies ErrorResponses<CreateSongError | GetSongError>;

@Controller()
class SongController {
    constructor(@Inject(SongService) readonly service: ISongService) {}

    @Get(ApiRoutes.Song)
    @Header("Cache-Control", "no-store")
    async get(@Param("songId") songId: string): Promise<Song> {
        return ControllerResult.unwrap(
            await this.service.get(songId),
            SONG_ERRORS
        );
    }

    @Get(ApiRoutes.Songs)
    @Header("Cache-Control", "no-store")
    async list(): Promise<Song[]> {
        return ControllerResult.unwrap(
            await this.service.list(),
            LIST_SONGS_ERRORS
        );
    }

    @Put(ApiRoutes.SaveSong)
    @Header("Cache-Control", "no-store")
    @AuthoringDocument({
        disabledMessage: "Song authoring is disabled",
        invalidJson: "Invalid song JSON",
        limit: "10mb",
        tooLarge: "Song exceeds the 10 MB document limit",
    })
    async upsert(
        @Param("songId") songId: string,
        @Body() body: unknown,
        @Res({ passthrough: true }) response: Response
    ): Promise<Song> {
        const result = ControllerResult.unwrap(
            await this.service.upsert(songId, body),
            SONG_ERRORS
        );

        response.status(result.created ? 201 : 200);

        return result.song;
    }
}

export { SongController };
