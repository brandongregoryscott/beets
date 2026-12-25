import type { DynamicModule } from "@nestjs/common";
import { Global, Module } from "@nestjs/common";
import PocketBase from "pocketbase";
import type { ApplicationSettings } from "./application-settings.js";
import { ApiMetrics } from "./api-metrics.js";
import { APPLICATION_SETTINGS } from "./application-settings.js";

@Global()
@Module({})
class RuntimeModule {
    static register(
        client: PocketBase,
        settings: ApplicationSettings
    ): DynamicModule {
        return {
            exports: [PocketBase, APPLICATION_SETTINGS, ApiMetrics],
            module: RuntimeModule,
            providers: [
                { provide: PocketBase, useValue: client },
                { provide: APPLICATION_SETTINGS, useValue: settings },
                { provide: ApiMetrics, useFactory: () => new ApiMetrics() },
            ],
        };
    }
}

export { RuntimeModule };
