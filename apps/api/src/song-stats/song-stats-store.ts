import type { FeedbackAction, SongStats } from "@beets/common";
import type PocketBase from "pocketbase";
import { isNumber } from "lodash-es";
import { ClientResponseError } from "pocketbase";
import { err, ok } from "true-myth/result";
import Task, { fromResult, tryOrElse } from "true-myth/task";

interface ISongStatsStore {
    get(songId: string): Task<SongStats, SongStatsStorageError>;
    increment(
        songId: string,
        action: FeedbackAction
    ): Task<SongStats, SongStatsStorageError>;
}

type SongStatsStorageError =
    | { cause: unknown; kind: "storage-failed" }
    | { cause: unknown; kind: "storage-unavailable" }
    | { cause: unknown; kind: "write-outcome-unknown" };

const SONG_STATS_COLLECTION = "songStats";

class SongStatsStore implements ISongStatsStore {
    constructor(readonly client: PocketBase) {}

    get(songId: string): Task<SongStats, SongStatsStorageError> {
        return tryOrElse(
            (cause): SongStatsStorageError => this.#classify(cause, false),
            () => this.#findRecord(songId)
        ).andThen((record) => {
            if (record == null) {
                return Task.resolve({
                    dislikes: 0,
                    likes: 0,
                    listens: 0,
                    songId,
                });
            }

            return fromResult(this.#decode(record, songId));
        });
    }

    increment(
        songId: string,
        action: FeedbackAction
    ): Task<SongStats, SongStatsStorageError> {
        // Preparing an empty record never increments a counter. A rejected
        // duplicate create means another writer created it; fetch that record.
        return tryOrElse(
            (cause): SongStatsStorageError => this.#classify(cause, false),
            async () => {
                const existing = await this.#findRecord(songId);

                if (existing != null) {
                    return existing;
                }

                try {
                    return await this.client
                        .collection(SONG_STATS_COLLECTION)
                        .create({ songId }, { requestKey: null });
                } catch (cause) {
                    if (
                        cause instanceof ClientResponseError &&
                        cause.status === 400 &&
                        cause.response.data?.songId?.code ===
                            "validation_not_unique"
                    ) {
                        const created = await this.#findRecord(songId);

                        if (created != null) {
                            return created;
                        }
                    }

                    throw cause;
                }
            }
        ).andThen((record) => {
            const field = {
                dislike: "dislikes",
                like: "likes",
                listen: "listens",
            }[action];

            // Even a single-operation batch encloses PocketBase's read and
            // increment in its transaction. Never replay an ambiguous batch.
            return tryOrElse(
                (cause): SongStatsStorageError => this.#classify(cause, true),
                () => {
                    const batch = this.client.createBatch();

                    batch
                        .collection(SONG_STATS_COLLECTION)
                        .update(record.id, { [field + "+"]: 1 });

                    return batch.send({ requestKey: null });
                }
            ).andThen((results) =>
                fromResult(
                    this.#decode(
                        Array.isArray(results) &&
                            results.length === 1 &&
                            results[0]?.status === 200
                            ? results[0].body
                            : undefined,
                        songId,
                        true
                    )
                )
            );
        });
    }

    #classify(cause: unknown, write: boolean): SongStatsStorageError {
        if (
            cause instanceof ClientResponseError &&
            cause.status > 0 &&
            (!write || cause.status < 500)
        ) {
            return { cause, kind: "storage-failed" };
        }

        return {
            cause,
            kind: write ? "write-outcome-unknown" : "storage-unavailable",
        };
    }

    #decode(value: unknown, expectedId: string, write = false) {
        if (value !== null && typeof value === "object") {
            const record = value as Record<string, unknown>;
            const { dislikes, likes, listens, songId } = record;

            if (
                songId === expectedId &&
                [likes, dislikes, listens].every(
                    (counter) =>
                        isNumber(counter) &&
                        Number.isSafeInteger(counter) &&
                        counter >= 0
                )
            ) {
                return ok<SongStats, SongStatsStorageError>({
                    dislikes: dislikes as number,
                    likes: likes as number,
                    listens: listens as number,
                    songId: expectedId,
                });
            }
        }

        return err<SongStats, SongStatsStorageError>({
            cause: new Error("Invalid PocketBase stats response"),
            kind: write ? "write-outcome-unknown" : "storage-failed",
        });
    }

    async #findRecord(songId: string) {
        const page = await this.client
            .collection(SONG_STATS_COLLECTION)
            .getList(1, 1, {
                filter: this.client.filter("songId = {:songId}", { songId }),
                requestKey: null,
            });

        return page.items[0];
    }
}

export { SongStatsStore };
export type { ISongStatsStore, SongStatsStorageError };
