import { Module } from "@nestjs/common";
import { PlaylistModule } from "../playlists/playlist-module.js";
import { SampleModule } from "../samples/sample-module.js";
import { SongModule } from "../songs/song-module.js";
import { StationController } from "./station-controller.js";
import { StationService } from "./station-service.js";
import { StationStore } from "./station-store.js";

@Module({
    controllers: [StationController],
    imports: [PlaylistModule, SongModule, SampleModule],
    providers: [StationStore, StationService],
})
class StationModule {}

export { StationModule };
