import type { DynamicModule } from "@nestjs/common";
import type PocketBase from "pocketbase";
import { Module } from "@nestjs/common";
import type { ApplicationSettings } from "./runtime/application-settings.js";
import { PlaylistModule } from "./playlists/playlist-module.js";
import { RealtimeModule } from "./realtime/realtime-module.js";
import { HealthController } from "./runtime/health-controller.js";
import { RuntimeModule } from "./runtime/runtime-module.js";
import { SampleModule } from "./samples/sample-module.js";
import { SongStatsModule } from "./song-stats/song-stats-module.js";
import { SongModule } from "./songs/song-module.js";
import { StationModule } from "./stations/station-module.js";

@Module({})
class AppModule {
    static register(
        client: PocketBase,
        settings: ApplicationSettings
    ): DynamicModule {
        return {
            controllers: [HealthController],
            imports: [
                RuntimeModule.register(client, settings),
                SampleModule,
                SongModule,
                PlaylistModule,
                StationModule,
                RealtimeModule,
                SongStatsModule,
            ],
            module: AppModule,
        };
    }
}

export { AppModule };
