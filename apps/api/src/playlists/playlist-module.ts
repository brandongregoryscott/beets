import { Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import { SongModule } from "../songs/song-module.js";
import { SongStore } from "../songs/song-store.js";
import { PlaylistController } from "./playlist-controller.js";
import { PlaylistService } from "./playlist-service.js";
import { PlaylistStore } from "./playlist-store.js";

@Module({
    controllers: [PlaylistController],
    exports: [PlaylistStore, PlaylistService],
    imports: [SongModule],
    providers: [
        {
            inject: [PocketBase],
            provide: PlaylistStore,
            useFactory: (pocketBase: PocketBase) =>
                new PlaylistStore(pocketBase),
        },
        {
            inject: [PlaylistStore, SongStore],
            provide: PlaylistService,
            useFactory: (playlistStore: PlaylistStore, songStore: SongStore) =>
                new PlaylistService(playlistStore, songStore),
        },
    ],
})
class PlaylistModule {}

export { PlaylistModule };
