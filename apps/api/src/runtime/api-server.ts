import type { Server } from "node:http";
import type { Logger } from "pino";
import type Result from "true-myth/result";
import { isString } from "lodash-es";
import { createServer } from "node:http";
import PocketBase, { BaseAuthStore } from "pocketbase";
import { err, ok } from "true-myth/result";
import Task, { fromResult, tryOrElse } from "true-myth/task";
import type { RuntimeConfig } from "../config/api-config.js";
import type { FeedError } from "../realtime/pocketbase-change-feed.js";
import type { PolicyError } from "../song-stats/feedback-policy.js";
import type { DependencyError } from "./pocketbase-session.js";
import { createApp } from "../app.js";
import { FeedbackPolicies } from "../song-stats/feedback-policy.js";
import { PocketbaseSession } from "./pocketbase-session.js";

type ListenerAddress = { host: string; port: number };

type ServerAddress = { metrics: ListenerAddress } & ListenerAddress;

type ServerError =
    | { cause: unknown; kind: "startup-failed" }
    | { kind: "server-stopped" }
    | DependencyError
    | FeedError
    | PolicyError;

/** Owns both HTTP listeners and all background work for one application instance. */
class ApiServer {
    readonly client: PocketBase;

    #abort = new AbortController();

    #checking: Promise<void> | undefined;

    #healthy = false;

    #metricsServer: Server | undefined;

    #running = false;

    #runtime: Awaited<ReturnType<typeof createApp>> | undefined;

    #server: Server | undefined;

    #session: PocketbaseSession;

    #starting: Task<ServerAddress, ServerError> | undefined;

    #stopping: Promise<void> | undefined;

    #timer: ReturnType<typeof setTimeout> | undefined;

    #unwatchAuth: () => void;

    constructor(
        readonly config: RuntimeConfig,
        readonly logger: Logger
    ) {
        this.client = new PocketBase(config.pocketbaseUrl, new BaseAuthStore());
        this.client.autoCancellation(false);
        this.#unwatchAuth = this.client.authStore.onChange(() => {
            // Local JWT expiry checks do not verify its server-side validity.
            // Wait for a successful authenticated check after every change.
            this.#healthy = false;
        });

        this.client.beforeSend = (url, options) => {
            options.signal = AbortSignal.any([
                this.#abort.signal,
                AbortSignal.timeout(config.requestTimeoutMs),
                ...(options.signal == null ? [] : [options.signal]),
            ]);

            return { options, url };
        };

        this.#session = new PocketbaseSession(this.client, config);
    }

    get isReady(): boolean {
        return (
            this.#running &&
            this.#stopping == null &&
            this.#healthy &&
            this.client.authStore.isValid &&
            (this.#runtime?.services.feed.isReady ?? false)
        );
    }

    start(): Task<ServerAddress, ServerError> {
        if (this.#stopping != null) {
            return Task.reject({ kind: "server-stopped" });
        }

        if (this.#starting != null) {
            return this.#starting;
        }

        this.#starting = tryOrElse(
            (cause: unknown): ServerError => ({
                cause,
                kind: "startup-failed",
            }),
            async () => {
                const deadline = setTimeout(
                    () => this.#abort.abort(),
                    this.config.startupTimeoutMs
                );

                try {
                    const result = await this.#boot();

                    if (result.isErr) {
                        await this.stop();
                    }

                    return result;
                } catch (cause) {
                    await this.stop();
                    throw cause;
                } finally {
                    clearTimeout(deadline);
                }
            }
        ).andThen(fromResult);

        return this.#starting;
    }

    stop(): Promise<void> {
        this.#stopping ??= this.#shutdown();

        return this.#stopping;
    }

    async #boot(): Promise<Result<ServerAddress, ServerError>> {
        const auth = await this.#wait(this.#session.authenticate());

        if (auth.isErr) {
            return err(auth.error);
        }

        const schema = await this.#wait(this.#session.check());

        if (schema.isErr) {
            return err(schema.error);
        }

        const settings = await this.#wait(this.#session.settings());

        if (settings.isErr) {
            return err(settings.error);
        }

        const policy = FeedbackPolicies.fromSettings(
            settings.value,
            this.config.feedback
        );

        if (policy.isErr) {
            return err(policy.error);
        }

        this.logger.info(
            { ...policy.value, event: "feedback-policy" },
            "feedback-policy"
        );
        this.#abort.signal.throwIfAborted();

        const initializing = createApp(
            this.client,
            (cause, context) => {
                // HTTP failures are already logged with their request context.
                if (context == null) {
                    this.logger.error(
                        { err: cause, event: "unexpected-request-error" },
                        "unexpected-request-error"
                    );
                }
            },
            (state) =>
                this.logger.info(
                    { event: "pocketbase-feed", ready: state.ready },
                    "pocketbase-feed"
                ),
            {
                feedback: policy.value,
                isReady: () => this.isReady,
                localAuthoring: this.config.localAuthoring,
                logger: this.logger,
                songWriteToken: this.config.songWriteToken,
                trustProxy: this.config.trustProxy,
            }
        );
        const runtime = await this.#wait(
            initializing.then(async (runtime) => {
                // Nest initialization can finish after startup was cancelled.
                // Release that container before it can start a feed or listener.
                if (this.#abort.signal.aborted) {
                    await runtime.stop();
                    this.#abort.signal.throwIfAborted();
                }

                return runtime;
            })
        );

        this.#runtime = runtime;

        const feed = await this.#wait(runtime.start());

        if (feed.isErr) {
            return err(feed.error);
        }

        this.#abort.signal.throwIfAborted();
        this.#server = runtime.nest.getHttpServer();
        this.#metricsServer = createServer(runtime.services.metrics.app);

        for (const server of [this.#server, this.#metricsServer]) {
            server.on("request", (_request, response) => {
                response.once("finish", () => {
                    if (this.#stopping != null) {
                        // A request active at close() can become idle afterwards.
                        setImmediate(() => server.closeIdleConnections());
                    }
                });
            });
        }

        const address = await this.#listen(
            this.#server,
            this.config.host,
            this.config.port
        );
        const metrics = await this.#listen(
            this.#metricsServer,
            this.config.metricsHost,
            this.config.metricsPort
        );

        this.logger.info(
            { ...metrics, event: "metrics-listening" },
            "metrics-listening"
        );
        this.#healthy = true;
        this.#running = true;
        this.#scheduleCheck();
        this.logger.info(
            { event: "listening", host: this.config.host, port: address.port },
            "listening"
        );

        return ok({ ...address, metrics });
    }

    async #listen(
        server: Server,
        host: string,
        port: number
    ): Promise<ListenerAddress> {
        await this.#wait(
            new Promise<void>((resolve, reject) => {
                const onError = (error: Error) => reject(error);

                server.once("error", onError);

                server.listen(port, host, () => {
                    server.off("error", onError);
                    resolve();
                });
            })
        );

        const address = server.address();

        if (address == null || isString(address)) {
            throw new Error("No listening address");
        }

        return { host, port: address.port };
    }

    #scheduleCheck(): void {
        if (this.#stopping != null) {
            return;
        }

        this.#timer = setTimeout(() => {
            this.#checking = (async () => {
                const result = await this.#session.check();

                if (this.#stopping != null) {
                    return;
                }

                this.#healthy = result.isOk;

                if (result.isErr) {
                    this.logger.error(
                        {
                            err: result.error.cause,
                            event: "pocketbase-check-failed",
                            kind: result.error.kind,
                        },
                        "pocketbase-check-failed"
                    );
                }
            })()
                .catch((cause: unknown) => {
                    if (this.#stopping != null) {
                        return;
                    }

                    this.#healthy = false;
                    this.logger.error(
                        { err: cause, event: "unexpected-check-error" },
                        "unexpected-check-error"
                    );
                })
                .finally(() => this.#scheduleCheck());
        }, this.config.checkIntervalMs);
        this.#timer.unref();
    }

    async #shutdown(): Promise<void> {
        this.#running = false;
        this.#healthy = false;
        clearTimeout(this.#timer);
        this.#unwatchAuth();

        // During startup there are no accepted writes to drain.
        if (this.#server == null) {
            this.#abort.abort();
        }

        const servers = [this.#server, this.#metricsServer].filter(
            (server) => server != null
        );
        const closed = Promise.all(
            servers.map(
                (server) =>
                    new Promise<void>((resolve) => {
                        server.close(() => resolve());
                    })
            )
        );
        let deadline: ReturnType<typeof setTimeout> | undefined;
        const expired = new Promise<void>((resolve) => {
            deadline = setTimeout(() => {
                this.logger.error(
                    { event: "shutdown-deadline" },
                    "shutdown-deadline"
                );

                for (const server of servers) {
                    server.closeAllConnections();
                }

                this.#abort.abort();
                resolve();
            }, this.config.shutdownTimeoutMs);
        });
        const streamsStopped = this.#runtime?.stop() ?? Promise.resolve();

        await Promise.race([Promise.all([closed, streamsStopped]), expired]);
        clearTimeout(deadline);
        this.#abort.abort();
        await this.#checking;
        this.logger.info({ event: "stopped" }, "stopped");
    }

    async #wait<Value>(operation: PromiseLike<Value>): Promise<Value> {
        this.#abort.signal.throwIfAborted();

        let onAbort = () => {};

        const aborted = new Promise<never>((_resolve, reject) => {
            onAbort = () => reject(new Error("Startup cancelled or timed out"));
            this.#abort.signal.addEventListener("abort", onAbort, {
                once: true,
            });
        });

        try {
            const value = await Promise.race([operation, aborted]);

            this.#abort.signal.throwIfAborted();

            return value;
        } finally {
            this.#abort.signal.removeEventListener("abort", onAbort);
        }
    }
}

export { ApiServer };
