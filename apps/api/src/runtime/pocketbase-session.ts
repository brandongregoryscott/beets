import type PocketBase from "pocketbase";
import { isNumber, isObjectLike, isString } from "lodash-es";
import { ClientResponseError, isTokenExpired } from "pocketbase";
import { err, ok } from "true-myth/result";
import Task, { fromResult, tryOrElse } from "true-myth/task";
import type { RuntimeConfig } from "../config/api-config.js";

type DependencyError = {
    cause?: unknown;
    kind: "batch-disabled" | "dependency-unavailable" | "unsupported-schema";
};

class PocketbaseSession {
    constructor(
        readonly client: PocketBase,
        readonly config: RuntimeConfig
    ) {}

    authenticate(): Task<void, DependencyError> {
        // Do not use the SDK's before-request autoRefreshThreshold. It can
        // retry requests; feedback increments must never be replayed.
        return this.#request(() =>
            this.client
                .collection("_superusers")
                .authWithPassword(
                    this.config.superuserEmail,
                    this.config.superuserPassword,
                    { requestKey: null }
                )
        ).map(() => undefined);
    }

    check(): Task<void, DependencyError> {
        return this.#refreshIfNeeded()
            .andThen(() =>
                this.#schema().orElse((failure) =>
                    failure.cause instanceof ClientResponseError &&
                    [401, 403].includes(failure.cause.status)
                        ? this.authenticate().andThen(() => this.#schema())
                        : Task.reject(failure)
                )
            )
            .andThen((collection) => {
                const fields: Record<string, unknown>[] = Array.isArray(
                    collection.fields
                )
                    ? collection.fields
                    : [];
                const songId = fields.find((field) => field.name === "songId");
                const countersValid = ["likes", "dislikes", "listens"].every(
                    (name) =>
                        fields.some(
                            (field) =>
                                field.name === name &&
                                field.type === "number" &&
                                field.onlyInt === true &&
                                field.min === 0
                        )
                );
                const indexes: unknown[] = Array.isArray(collection.indexes)
                    ? collection.indexes
                    : [];
                const uniqueId = indexes.some(
                    (index) =>
                        isString(index) &&
                        !isObjectLike(index) &&
                        /^CREATEUNIQUEINDEX(?:IFNOTEXISTS)?[a-z0-9_]+ONsongStats\(songId\)$/i.test(
                            index.replace(/[\s"`\[\];]/g, "")
                        )
                );

                return fromResult(
                    collection.type === "base" &&
                        collection.createRule === null &&
                        collection.updateRule === null &&
                        collection.deleteRule === null &&
                        songId?.type === "text" &&
                        songId.max === 100 &&
                        songId.required === true &&
                        countersValid &&
                        uniqueId
                        ? ok<void, DependencyError>(undefined)
                        : err<void, DependencyError>({
                              kind: "unsupported-schema",
                          })
                );
            })
            .andThen(() => this.settings())
            .map(() => undefined);
    }

    settings(): Task<Record<string, unknown>, DependencyError> {
        return this.#request(() =>
            this.client.settings.getAll({ requestKey: null })
        ).andThen((settings) => {
            const batch = settings.batch as
                { enabled?: unknown; maxRequests?: unknown } | undefined;

            return batch?.enabled === true &&
                isNumber(batch.maxRequests) &&
                !isObjectLike(batch.maxRequests) &&
                batch.maxRequests >= 1
                ? Task.resolve(settings)
                : Task.reject<Record<string, unknown>, DependencyError>({
                      kind: "batch-disabled",
                  });
        });
    }

    #refreshIfNeeded(): Task<void, DependencyError> {
        if (
            !this.client.authStore.isValid ||
            !this.client.authStore.isSuperuser
        ) {
            return this.authenticate();
        }

        if (
            !isTokenExpired(
                this.client.authStore.token,
                this.config.refreshMarginSeconds
            )
        ) {
            return Task.resolve(undefined);
        }

        return this.#request(() =>
            this.client
                .collection("_superusers")
                .authRefresh({ requestKey: null })
        )
            .map(() => undefined)
            .orElse((failure) =>
                failure.cause instanceof ClientResponseError &&
                [401, 403].includes(failure.cause.status)
                    ? this.authenticate()
                    : Task.reject(failure)
            );
    }

    #request<Value>(
        operation: () => Promise<Value>
    ): Task<Value, DependencyError> {
        return tryOrElse(
            (cause: unknown): DependencyError => ({
                cause,
                kind: "dependency-unavailable",
            }),
            operation
        );
    }

    #schema() {
        return this.#request(() =>
            this.client.collections.getOne("songStats", { requestKey: null })
        );
    }
}

export { PocketbaseSession };
export type { DependencyError };
