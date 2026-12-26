import { Module } from "@nestjs/common";
import { ListenerPresence } from "../listeners/listener-presence.js";
import { SongStatsEvents } from "./song-stats-events.js";
import { StreamsController } from "./streams-controller.js";

@Module({
    controllers: [StreamsController],
    exports: [ListenerPresence, SongStatsEvents],
    providers: [ListenerPresence, SongStatsEvents],
})
class RealtimeModule {}

export { RealtimeModule };
