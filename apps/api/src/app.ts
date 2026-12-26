import "reflect-metadata";
import type PocketBase from "pocketbase";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express from "express";
import type { FeedObserver } from "./realtime/pocketbase-change-feed.js";
import type {
    AppOptions,
    RequestContext,
} from "./runtime/application-settings.js";
import { AppModule } from "./app-module.js";
import { getAppServices } from "./app-services.js";
import { ControllerExceptionFilter } from "./controllers/controller-exception-filter.js";
import { requestLogging } from "./logger.js";

async function createApp(
    client: PocketBase,
    onUnexpectedError: (error: unknown, context?: RequestContext) => void,
    observeFeed: FeedObserver = () => {},
    options: AppOptions = {}
) {
    let stopped = false;
    let stopping: Promise<void> | undefined;
    const app = express();

    app.disable("x-powered-by");
    app.set("trust proxy", options.trustProxy ?? false);
    app.use(requestLogging(options.logger));

    const nest = await NestFactory.create(
        AppModule.register(client, {
            ...options,
            isReady:
                options.isReady ??
                (() => services.feed.isReady && client.authStore.isValid),
            isStopped: () => stopped,
            observeFeed: (state) => {
                try {
                    observeFeed(state);
                } catch (error) {
                    onUnexpectedError(error);
                }
            },
            onUnexpectedError,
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
    nest.useGlobalFilters(new ControllerExceptionFilter(onUnexpectedError));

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
        start: () => services.feed.start(),
        stop: (): Promise<void> => {
            stopping ??= (async () => {
                stopped = true;
                services.limiter.stop();
                services.streams.stop();
                await services.feed.stop();
                await nest.close();
            })();

            return stopping;
        },
    };
}

// eslint-disable-next-line collation/export-matches-filename -- `app.ts` is a standard filename for the API entrypoint
export { createApp };
export type { AppOptions, RequestContext };
