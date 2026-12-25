import { Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import { SampleModule } from "../samples/sample-module.js";
import { SampleStore } from "../samples/sample-store.js";
import { SongController } from "./song-controller.js";
import { SongService } from "./song-service.js";
import { SongStore } from "./song-store.js";

@Module({
    controllers: [SongController],
    exports: [SongStore, SongService],
    imports: [SampleModule],
    providers: [
        {
            inject: [PocketBase],
            provide: SongStore,
            useFactory: (pocketBase: PocketBase) => new SongStore(pocketBase),
        },
        {
            inject: [SongStore, SampleStore],
            provide: SongService,
            useFactory: (songStore: SongStore, sampleStore: SampleStore) =>
                new SongService(songStore, sampleStore),
        },
    ],
})
class SongModule {}

export { SongModule };
