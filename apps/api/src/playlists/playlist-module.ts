import { Module } from "@nestjs/common";
import { SongModule } from "../songs/song-module.js";
import { PlaylistController } from "./playlist-controller.js";
import { PlaylistService } from "./playlist-service.js";
import { PlaylistStore } from "./playlist-store.js";

@Module({
    controllers: [PlaylistController],
    exports: [PlaylistStore],
    imports: [SongModule],
    providers: [PlaylistStore, PlaylistService],
})
class PlaylistModule {}

export { PlaylistModule };
