import { EventSource } from "eventsource";
import PocketBase from "pocketbase";
import Task, { tryOrElse } from "true-myth/task";
import type { SongStatsEvents } from "./song-stats-events.js";

type FeedObserver = (state: FeedState) => void;

type FeedError = { cause: unknown; kind: "feed-unavailable" };

type FeedState = { cause?: unknown; ready: boolean };

/** Owns a dedicated SDK realtime connection sharing the service auth store. */
class PocketbaseChangeFeed {
    #active = false;

    #client: PocketBase;

    #operation = Promise.resolve();

    #ready = false;

    #retry: ReturnType<typeof setTimeout> | undefined;

    #started: Task<void, FeedError> | undefined;

    #stopped = false;

    #unwatchAuth: (() => void) | undefined;

    constructor(
        client: PocketBase,
        readonly events: SongStatsEvents,
        readonly observe: FeedObserver
    ) {
        this.#client = new PocketBase(client.baseURL, client.authStore);
        this.#client.autoCancellation(false);
        this.#client.beforeSend = client.beforeSend;
        this.#client.realtime.onDisconnect = () => this.#setReady(false);
    }

    get isReady(): boolean {
        return this.#ready;
    }

    start(): Task<void, FeedError> {
        if (this.#stopped) {
            return Task.reject({
                cause: new Error("Change feed stopped"),
                kind: "feed-unavailable",
            });
        }

        if (this.#started != null) {
            return this.#started;
        }

        this.#active = true;
        // The SDK requires the Node EventSource implementation as a global.
        globalThis.EventSource ??= EventSource;
        this.#unwatchAuth = this.#client.authStore.onChange(() => {
            this.#setReady(false);
            this.#queueReconnect();
        });

        const connecting = this.#subscribe();

        // Track completion for shutdown/auth changes; the public Task preserves
        // the startup failure rather than rejecting an unobserved promise.
        this.#operation = connecting.catch(() => {});
        this.#started = tryOrElse(
            (cause: unknown): FeedError => ({
                cause,
                kind: "feed-unavailable",
            }),
            async () => {
                try {
                    await connecting;
                } catch (cause) {
                    await this.stop();
                    throw cause;
                }
            }
        );

        return this.#started;
    }

    async stop(): Promise<void> {
        this.#active = false;
        this.#stopped = true;
        this.#unwatchAuth?.();
        this.#unwatchAuth = undefined;
        clearTimeout(this.#retry);
        this.#setReady(false);
        // Unsubscribe first to cancel an in-flight initial SDK connection.
        await this.#client.realtime.unsubscribe();
        await this.#operation;
        await this.#client.realtime.unsubscribe();
    }

    #queueReconnect(): void {
        if (!this.#active) {
            return;
        }

        clearTimeout(this.#retry);
        this.#operation = this.#operation.then(async () => {
            clearTimeout(this.#retry);

            if (!this.#active) {
                return;
            }

            try {
                await this.#subscribe();
            } catch (cause) {
                this.#setReady(false, cause);

                if (this.#active) {
                    this.#retry = setTimeout(
                        () => this.#queueReconnect(),
                        1000
                    );
                    this.#retry.unref();
                }
            }
        });
    }

    #setReady(ready: boolean, cause?: unknown): void {
        this.#ready = ready && this.#active;
        this.observe({
            ready: this.#ready,
            ...(cause == null ? {} : { cause }),
        });
    }

    async #subscribe(): Promise<void> {
        await this.#client.realtime.unsubscribe();

        if (!this.#active) {
            return;
        }

        if (
            !this.#client.authStore.isValid ||
            !this.#client.authStore.isSuperuser
        ) {
            // A subscription can connect anonymously while silently receiving
            // no protected records. That must never count as a healthy bridge.
            throw new Error(
                "PocketBase change feed requires valid superuser authentication"
            );
        }

        // Register both before the SDK completes PB_CONNECT. It emits this
        // callback only after restoring server-side subscription permissions.
        await Promise.all([
            this.#client.realtime.subscribe("PB_CONNECT", () => {
                if (!this.#active) {
                    return;
                }

                this.#setReady(true);
                this.events.invalidateAll();
            }),
            this.#client.collection("songStats").subscribe("*", () => {
                if (this.#active) {
                    // Conservatively includes old IDs after rename and delete.
                    this.events.invalidateAll();
                }
            }),
        ]);
    }
}

export { PocketbaseChangeFeed };
export type { FeedError, FeedObserver };
