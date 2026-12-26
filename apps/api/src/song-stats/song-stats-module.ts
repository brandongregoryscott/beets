import type { MiddlewareConsumer, NestModule } from "@nestjs/common";
import { ApiRoutes, FEEDBACK_ACTIONS } from "@beets/common";
import { Inject, Module, RequestMethod } from "@nestjs/common";
import PocketBase from "pocketbase";
import type { ApplicationSettings } from "../runtime/application-settings.js";
import { RealtimeModule } from "../realtime/realtime-module.js";
import { SongStatsEvents } from "../realtime/song-stats-events.js";
import { APPLICATION_SETTINGS } from "../runtime/application-settings.js";
import { FeedbackLimiter } from "./feedback-limiter.js";
import { SongStatsController } from "./song-stats-controller.js";
import { SongStatsService } from "./song-stats-service.js";
import { SongStatsStore } from "./song-stats-store.js";

@Module({
    controllers: [SongStatsController],
    exports: [SongStatsService, FeedbackLimiter],
    imports: [RealtimeModule],
    providers: [
        {
            inject: [PocketBase],
            provide: SongStatsStore,
            useFactory: (client: PocketBase) => new SongStatsStore(client),
        },
        {
            inject: [SongStatsStore, SongStatsEvents],
            provide: SongStatsService,
            useFactory: (store: SongStatsStore, events: SongStatsEvents) =>
                new SongStatsService(store, events),
        },
        {
            inject: [APPLICATION_SETTINGS],
            provide: FeedbackLimiter,
            useFactory: (settings: ApplicationSettings) =>
                new FeedbackLimiter(
                    settings.feedback ?? { maxRequests: 2, windowSeconds: 60 }
                ),
        },
    ],
})
class SongStatsModule implements NestModule {
    constructor(@Inject(FeedbackLimiter) readonly limiter: FeedbackLimiter) {}

    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(this.limiter.handle).forRoutes(
            ...FEEDBACK_ACTIONS.map((action) => ({
                method: RequestMethod.POST,
                path: ApiRoutes.songStatsFeedbackRoute(action),
            }))
        );
    }
}

export { SongStatsModule };
