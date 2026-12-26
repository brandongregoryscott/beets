import { Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import { PlaylistModule } from "../playlists/playlist-module.js";
import { PlaylistStore } from "../playlists/playlist-store.js";
import { SampleModule } from "../samples/sample-module.js";
import { SampleStore } from "../samples/sample-store.js";
import { SongModule } from "../songs/song-module.js";
import { SongStore } from "../songs/song-store.js";
import { StationController } from "./station-controller.js";
import { StationService } from "./station-service.js";
import { StationStore } from "./station-store.js";

@Module({
    controllers: [StationController],
    exports: [StationStore, StationService],
    imports: [PlaylistModule, SongModule, SampleModule],
    providers: [
        {
            inject: [PocketBase],
            provide: StationStore,
            useFactory: (pocketBase: PocketBase) =>
                new StationStore(pocketBase),
        },
        {
            inject: [StationStore, PlaylistStore, SongStore, SampleStore],
            provide: StationService,
            useFactory: (
                stationStore: StationStore,
                playlistStore: PlaylistStore,
                songStore: SongStore,
                sampleStore: SampleStore
            ) =>
                new StationService(
                    stationStore,
                    playlistStore,
                    songStore,
                    sampleStore
                ),
        },
    ],
})
class StationModule {}

export { StationModule };
