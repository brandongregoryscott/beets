import { Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import { SampleController } from "./sample-controller.js";
import { SampleService } from "./sample-service.js";
import { SampleStore } from "./sample-store.js";

@Module({
    controllers: [SampleController],
    exports: [SampleStore, SampleService],
    providers: [
        {
            inject: [PocketBase],
            provide: SampleStore,
            useFactory: (pocketBase: PocketBase) => new SampleStore(pocketBase),
        },
        {
            inject: [SampleStore],
            provide: SampleService,
            useFactory: (sampleStore: SampleStore) =>
                new SampleService(sampleStore),
        },
    ],
})
class SampleModule {}

export { SampleModule };
