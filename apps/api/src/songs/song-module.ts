import { Module } from "@nestjs/common";
import { SampleModule } from "../samples/sample-module.js";
import { SongController } from "./song-controller.js";
import { SongService } from "./song-service.js";
import { SongStore } from "./song-store.js";

@Module({
    controllers: [SongController],
    exports: [SongStore],
    imports: [SampleModule],
    providers: [SongStore, SongService],
})
class SongModule {}

export { SongModule };
