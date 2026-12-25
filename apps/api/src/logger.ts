import type { Request, RequestHandler, Response } from "express";
import type { ServerResponse } from "node:http";
import type { DestinationStream, Logger } from "pino";
import { isEmpty, isObjectLike, isString } from "lodash-es";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import pino from "pino";
import { safeError } from "./safe-error.js";

declare global {
    namespace Express {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- Express requires this name for declaration merging.
        interface Request {
            logger: Logger;
        }
    }
}

type RequestContext = { request: Request; requestId: string };

type RequestState = {
    done: boolean;
    failed: boolean;
    logger: Logger;
    request: Request;
    start: bigint;
    stream: boolean;
};

const context = new AsyncLocalStorage<RequestContext>();

const requests = new WeakMap<ServerResponse, RequestState>();

const methods = new Set([
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "HEAD",
    "OPTIONS",
]);

const logger = createLogger("beets-api");

function createLogger(
    service: string,
    destination?: DestinationStream,
    env: NodeJS.ProcessEnv = process.env
): Logger {
    return pino(
        {
            base: {
                environment: env.APP_ENV ?? env.NODE_ENV ?? "development",
                service,
                version:
                    [env.SOURCE_COMMIT, env.APP_VERSION].find(
                        (value) => value != null && !isEmpty(value.trim())
                    ) ?? "unknown",
            },
            formatters: { level: (level) => ({ level }) },
            level: env.LOG_LEVEL ?? "info",
            mixin: (_object, _level, instance) =>
                requestContextFields(instance),
            redact: {
                paths: [
                    "authorization",
                    "cookie",
                    "password",
                    "token",
                    "secret",
                    "clientSecret",
                    "headers",
                    "body",
                    "url",
                    "path",
                    "originalUrl",
                    "*.authorization",
                    "*.cookie",
                    "*.password",
                    "*.token",
                    "*.secret",
                    "*.clientSecret",
                    "*.headers",
                    "*.body",
                    "*.url",
                    "*.originalUrl",
                ],
                remove: true,
            },
            serializers: {
                cause: safeError,
                err: safeError,
                error: safeError,
                req: () => undefined,
                request: () => undefined,
                res: () => undefined,
                response: () => undefined,
            },
            timestamp: pino.stdTimeFunctions.isoTime,
        },
        destination
    );
}

const logRequestError = (response: Response, error: unknown): void => {
    const state = requests.get(response);

    if (state != null) {
        state.failed = true;
    }

    const log = state?.logger ?? response.req?.logger ?? logger;
    const event = state?.stream === true ? "stream.error" : "request.failed";

    log.error({ err: error, event, route: routeTemplate(response.req) }, event);
};

const logStreamOpen = (response: ServerResponse): void => {
    const state = requests.get(response);

    if (state == null || state.stream || state.done) {
        return;
    }

    state.stream = true;
    state.logger.info(
        {
            ...fields(state, response),
            durationMs: elapsed(state),
            event: "stream.opened",
        },
        "stream opened"
    );
};

const requestLogging =
    (root: Logger = logger): RequestHandler =>
    (request, response, next) => {
        const requestId = randomUUID();
        const log = root.child({ method: method(request), requestId });

        request.logger = log;
        response.setHeader("X-Request-Id", requestId);

        const state: RequestState = {
            done: false,
            failed: false,
            logger: log,
            request,
            start: process.hrtime.bigint(),
            stream: false,
        };

        requests.set(response, state);

        const complete = () => logCompletion(state, response);

        response.once("finish", complete);
        response.once("close", complete);

        response.once("error", (error) => {
            if (!state.done) {
                logRequestError(response, error);
            }
        });

        context.run({ request, requestId }, () => next());
    };

const method = (request: Request) =>
    methods.has(request.method) ? request.method : "OTHER";

const routeTemplate = (request?: Request): string => {
    const path = (request?.route as { path?: unknown } | undefined)?.path;

    return isString(path) && !isObjectLike(path) ? path : "__unmatched__";
};

const requestContextFields = (instance: Logger) => {
    const active = context.getStore();

    if (active == null) {
        return {};
    }

    const bound = instance.bindings();
    const result: { method?: string; requestId?: string; route: string } = {
        route: routeTemplate(active.request),
    };

    if (bound.method == null) {
        result.method = method(active.request);
    }

    if (bound.requestId == null) {
        result.requestId = active.requestId;
    }

    return result;
};

const elapsed = (state: RequestState) =>
    Number(process.hrtime.bigint() - state.start) / 1e6;

const fields = (state: RequestState, response: ServerResponse) => ({
    route: routeTemplate(state.request),
    statusCode: response.statusCode,
});

const completionLevel = (
    state: RequestState,
    response: ServerResponse
): "debug" | "error" | "info" | "warn" => {
    if (state.failed || response.statusCode >= 500) {
        return "error";
    }

    if (
        !state.stream &&
        (!response.writableFinished || response.statusCode >= 400)
    ) {
        return "warn";
    }

    if (state.request.path === "/health" || state.request.path === "/ready") {
        return "debug";
    }

    return "info";
};

const completionFields = (state: RequestState, response: ServerResponse) => {
    const details = {
        ...fields(state, response),
        aborted: !response.writableFinished,
    };

    if (state.stream) {
        return {
            ...details,
            connectionDurationMs: elapsed(state),
            event: "stream.closed",
        };
    }

    let event = "request.completed";

    if (details.aborted) {
        event = "request.aborted";
    }

    return { ...details, durationMs: elapsed(state), event };
};

const logCompletion = (state: RequestState, response: ServerResponse): void => {
    if (state.done) {
        return;
    }

    state.done = true;
    requests.delete(response);

    const level = completionLevel(state, response);
    const details = completionFields(state, response);

    state.logger[level](details, details.event);
};

export { createLogger, logger, logRequestError, logStreamOpen, requestLogging };
