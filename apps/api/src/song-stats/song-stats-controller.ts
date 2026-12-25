import type { FeedbackAction, SongStats } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import {
    Controller,
    Get,
    Header,
    HttpCode,
    Inject,
    Param,
    Post,
} from "@nestjs/common";
import type { ErrorResponses } from "../controllers/controller-result.js";
import type {
    ISongStatsService,
    SongStatsError,
} from "./song-stats-service.js";
import { ControllerResult } from "../controllers/controller-result.js";
import { SongStatsService } from "./song-stats-service.js";

const SONG_STATS_ERRORS = {
    "invalid-song-id": { message: "invalid songId", status: 400 },
    "storage-failed": { message: "failed to access song stats", status: 500 },
    "storage-unavailable": { message: "song stats unavailable", status: 503 },
    "write-outcome-unknown": {
        message: "song stats write outcome unknown",
        status: 503,
    },
} satisfies ErrorResponses<SongStatsError>;

@Controller()
class SongStatsController {
    constructor(
        @Inject(SongStatsService) readonly service: ISongStatsService
    ) {}

    @Post(ApiRoutes.songStatsFeedbackRoute("dislike"))
    @HttpCode(200)
    @Header("Cache-Control", "no-store")
    async dislike(@Param("songId") songId: string): Promise<SongStats> {
        return this.#increment(songId, "dislike");
    }

    @Get(ApiRoutes.SongStats)
    @Header("Cache-Control", "no-store")
    async get(@Param("songId") songId: string): Promise<SongStats> {
        return ControllerResult.unwrap(
            await this.service.get(songId),
            SONG_STATS_ERRORS
        );
    }

    @Post(ApiRoutes.songStatsFeedbackRoute("like"))
    @HttpCode(200)
    @Header("Cache-Control", "no-store")
    async like(@Param("songId") songId: string): Promise<SongStats> {
        return this.#increment(songId, "like");
    }

    @Post(ApiRoutes.songStatsFeedbackRoute("listen"))
    @HttpCode(200)
    @Header("Cache-Control", "no-store")
    async listen(@Param("songId") songId: string): Promise<SongStats> {
        return this.#increment(songId, "listen");
    }

    async #increment(
        songId: string,
        action: FeedbackAction
    ): Promise<SongStats> {
        return ControllerResult.unwrap(
            await this.service.increment(songId, action),
            SONG_STATS_ERRORS
        );
    }
}

export { SongStatsController };
