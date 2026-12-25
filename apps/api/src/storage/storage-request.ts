import type PocketBase from "pocketbase";
import type { RecordModel } from "pocketbase";
import { chunk, uniq } from "lodash-es";
import { ClientResponseError } from "pocketbase";
import Task, { tryOrElse } from "true-myth/task";

type StorageError =
    | { cause: unknown; kind: "invalid-record" }
    | { cause: unknown; kind: "rejected" }
    | { cause: unknown; kind: "storage-unavailable" }
    | { cause: unknown; kind: "unexpected" }
    | { kind: "not-found" };

const READ_BATCH_SIZE = 100;

/** Shared SDK error translation and single-document writes; never replay a write. */
class StorageRequest {
    static decode<Value>(operation: () => Value): Task<Value, StorageError> {
        try {
            return Task.resolve(operation());
        } catch (cause) {
            return Task.reject({ cause, kind: "invalid-record" });
        }
    }

    static getByIds(
        client: PocketBase,
        collection: string,
        ids: readonly string[],
        fields?: string
    ): Task<RecordModel[], StorageError> {
        return this.run(async () => {
            const uniqueIds = uniq(ids);
            const records: RecordModel[] = [];

            for (const batch of chunk(uniqueIds, READ_BATCH_SIZE)) {
                const parameters = Object.fromEntries(
                    batch.map((id, index) => [`id${index}`, id])
                );
                const filter = client.filter(
                    batch
                        .map((_id, index) => `id = {:id${index}}`)
                        .join(" || "),
                    parameters
                );

                records.push(
                    ...(await client
                        .collection(collection)
                        .getFullList({ fields, filter, requestKey: null }))
                );
            }

            return records;
        });
    }

    static run<Value>(
        operation: () => Promise<Value>
    ): Task<Value, StorageError> {
        return tryOrElse((cause): StorageError => {
            if (!(cause instanceof ClientResponseError)) {
                return { cause, kind: "unexpected" };
            }

            if (cause.status === 404) {
                return { kind: "not-found" };
            }

            return {
                cause,
                kind: cause.status === 400 ? "rejected" : "storage-unavailable",
            };
        }, operation);
    }

    static upsert(
        client: PocketBase,
        collection: string,
        id: string,
        body: Record<string, unknown>
    ): Task<boolean, StorageError> {
        return this.run(async () => {
            const records = client.collection(collection);
            let exists = false;

            try {
                await records.getOne(id, { requestKey: null });
                exists = true;
            } catch (cause) {
                if (
                    !(cause instanceof ClientResponseError) ||
                    cause.status !== 404
                ) {
                    throw cause;
                }
            }

            if (exists) {
                await records.update(id, body, { requestKey: null });
            } else {
                await records.create({ ...body, id }, { requestKey: null });
            }

            return !exists;
        });
    }
}

export { StorageRequest };
export type { StorageError };
