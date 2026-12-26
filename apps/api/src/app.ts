import "reflect-metadata";
import type PocketBase from "pocketbase";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express from "express";
import type { ApplicationSettings } from "./runtime/application-settings.js";
import { AppModule } from "./app-module.js";
import { ControllerExceptionFilter } from "./controllers/controller-exception-filter.js";
import { requestLogging } from "./logger.js";
import { ApiMetrics } from "./runtime/api-metrics.js";

async function createApp(
    client: PocketBase,
    options: ApplicationSettings = {}
) {
    const app = express();

    app.disable("x-powered-by");
    app.set("trust proxy", options.trustProxy ?? false);
    app.use(requestLogging(options.logger));

    const nest = await NestFactory.create(
        AppModule.register(client, {
            ...options,
            isReady: options.isReady ?? (() => client.authStore.isValid),
        }),
        new ExpressAdapter(app),
        { abortOnError: false, bodyParser: false, logger: false }
    );
    const metrics = nest.get(ApiMetrics);

    nest.use(metrics.handle);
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

    return { app, metrics, nest, stop: () => nest.close() };
}

// eslint-disable-next-line collation/export-matches-filename -- `app.ts` is a standard filename for the API entrypoint
export { createApp };
