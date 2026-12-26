import "reflect-metadata";
import type { Provider, Type } from "@nestjs/common";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express from "express";
import type { AppOptions } from "../../src/runtime/application-settings.js";
import { ControllerExceptionFilter } from "../../src/controllers/controller-exception-filter.js";
import { APPLICATION_SETTINGS } from "../../src/runtime/application-settings.js";

/** Exercise Nest's route/guard/interceptor pipeline with a mocked service. */
async function createControllerTestApp(
    controller: Type,
    providers: Provider[],
    options: AppOptions = {}
) {
    const app = express();
    const nest = await NestFactory.create(
        {
            controllers: [controller],
            module: ControllerTestModule,
            providers: [
                ...providers,
                {
                    provide: APPLICATION_SETTINGS,
                    useValue: {
                        ...options,
                        isStopped: () => false,
                        observeFeed: () => {},
                        onUnexpectedError: () => {},
                    },
                },
            ],
        },
        new ExpressAdapter(app),
        { abortOnError: false, bodyParser: false, logger: false }
    );

    nest.useGlobalFilters(new ControllerExceptionFilter(() => {}));
    await nest.init();

    return { app, stop: () => nest.close() };
}

@Module({})
class ControllerTestModule {}

export { createControllerTestApp };
