import { Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import type { ApplicationSettings } from "../runtime/application-settings.js";
import { ListenerPresence } from "../listeners/listener-presence.js";
import { APPLICATION_SETTINGS } from "../runtime/application-settings.js";
import { PocketbaseChangeFeed } from "./pocketbase-change-feed.js";
import { SongStatsEvents } from "./song-stats-events.js";
import { StreamsController } from "./streams-controller.js";

@Module({
    controllers: [StreamsController],
    exports: [ListenerPresence, SongStatsEvents, PocketbaseChangeFeed],
    providers: [
        ListenerPresence,
        SongStatsEvents,
        {
            inject: [PocketBase, SongStatsEvents, APPLICATION_SETTINGS],
            provide: PocketbaseChangeFeed,
            useFactory: (
                client: PocketBase,
                events: SongStatsEvents,
                settings: ApplicationSettings
            ) => new PocketbaseChangeFeed(client, events, settings.observeFeed),
        },
    ],
})
class RealtimeModule {}

export { RealtimeModule };
