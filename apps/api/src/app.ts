import "reflect-metadata";
import type PocketBase from "pocketbase";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express from "express";
import type { AppOptions } from "./runtime/application-settings.js";
import { AppModule } from "./app-module.js";
import { getAppServices } from "./app-services.js";
import { ControllerExceptionFilter } from "./controllers/controller-exception-filter.js";
import { requestLogging } from "./logger.js";

async function createApp(client: PocketBase, options: AppOptions = {}) {
    let stopped = false;
    let stopping: Promise<void> | undefined;
    const app = express();

    app.disable("x-powered-by");
    app.set("trust proxy", options.trustProxy ?? false);
    app.use(requestLogging(options.logger));

    const nest = await NestFactory.create(
        AppModule.register(client, {
            ...options,
            isReady: options.isReady ?? (() => client.authStore.isValid),
            isStopped: () => stopped,
        }),
        new ExpressAdapter(app),
        { abortOnError: false, bodyParser: false, logger: false }
    );
    const services = getAppServices(nest);

    nest.use(services.metrics.handle);
    nest.enableCors({
        exposedHeaders: ["Accept-Ranges", "Content-Range", "ETag"],
        methods: ["GET", "HEAD", "POST", "PUT", "OPTIONS"],
    });
    nest.useGlobalFilters(new ControllerExceptionFilter());

    try {
        await nest.init();
    } catch (error) {
        await nest.close();
        throw error;
    }

    return {
        app,
        nest,
        services,
        stop: (): Promise<void> => {
            stopping ??= (async () => {
                stopped = true;
                services.limiter.stop();
                services.streams.stop();
                await nest.close();
            })();

            return stopping;
        },
    };
}

// eslint-disable-next-line collation/export-matches-filename -- `app.ts` is a standard filename for the API entrypoint
export { createApp };
export type { AppOptions };
