import { Module } from "@nestjs/common";
import { SampleController } from "./sample-controller.js";
import { SampleService } from "./sample-service.js";
import { SampleStore } from "./sample-store.js";

@Module({
    controllers: [SampleController],
    exports: [SampleStore],
    providers: [SampleStore, SampleService],
})
class SampleModule {}

export { SampleModule };
