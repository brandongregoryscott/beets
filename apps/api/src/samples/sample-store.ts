import type { Sample } from "@beets/common";
import type PocketBase from "pocketbase";
import type { RecordModel } from "pocketbase";
import { ApiRoutes, SampleDocument } from "@beets/common";
import { isEmpty, isNumber } from "lodash-es";
import Task from "true-myth/task";
import type { StorageError } from "../storage/storage-request.js";
import { StorageRequest } from "../storage/storage-request.js";

interface ISampleStore {
    getAudioUrl(
        id: string,
        signal: AbortSignal
    ): Task<string, SampleStorageError>;
    getDurations(
        ids: readonly string[]
    ): Task<Map<string, number>, SampleStorageError>;
    getMany(
        ids: readonly string[]
    ): Task<Map<string, Sample>, SampleStorageError>;
    list(): Task<Sample[], SampleStorageError>;
}

type SampleStorageError = StorageError;

type SampleRecord = {
    audio: string;
    metadata: Sample["metadata"];
    name: string;
} & RecordModel;

type SampleDurationRecord = {
    metadata: { duration?: unknown } | null;
} & RecordModel;

const SAMPLES_COLLECTION = "samples";

class SampleStore implements ISampleStore {
    constructor(readonly client: PocketBase) {}

    getAudioUrl(
        id: string,
        signal: AbortSignal
    ): Task<string, SampleStorageError> {
        return StorageRequest.run(async () => {
            const record = await this.client
                .collection<SampleRecord>(SAMPLES_COLLECTION)
                .getOne(id, { requestKey: null, signal });

            return this.client.files.getURL(record, record.audio);
        });
    }

    getDurations(
        ids: readonly string[]
    ): Task<Map<string, number>, SampleStorageError> {
        if (isEmpty(ids)) {
            return Task.resolve(new Map());
        }

        return StorageRequest.getByIds(
            this.client,
            SAMPLES_COLLECTION,
            ids,
            "id,metadata.duration"
        ).andThen((records) =>
            StorageRequest.decode(() => {
                const durations = new Map<string, number>();

                for (const record of records) {
                    const { metadata } = record as SampleDurationRecord;
                    const duration = metadata?.duration;

                    if (
                        !isNumber(duration) ||
                        !Number.isFinite(duration) ||
                        duration <= 0
                    ) {
                        throw new Error("Invalid stored sample duration");
                    }

                    durations.set(record.id, duration);
                }

                return durations;
            })
        );
    }

    getMany(
        ids: readonly string[]
    ): Task<Map<string, Sample>, SampleStorageError> {
        if (isEmpty(ids)) {
            return Task.resolve(new Map());
        }

        return StorageRequest.getByIds(
            this.client,
            SAMPLES_COLLECTION,
            ids,
            "id,name,metadata"
        ).andThen((records) =>
            StorageRequest.decode(() => {
                const samples = new Map<string, Sample>();

                for (const record of records) {
                    samples.set(record.id, this.#decode(record));
                }

                return samples;
            })
        );
    }

    list(): Task<Sample[], SampleStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection<SampleRecord>(SAMPLES_COLLECTION)
                .getFullList({ requestKey: null, sort: "name" })
        ).andThen((records) =>
            StorageRequest.decode(() =>
                records.map((record) => this.#decode(record))
            )
        );
    }

    #decode(record: RecordModel): Sample {
        return SampleDocument.parse({
            audioUrl: ApiRoutes.sampleAudio(record.id),
            id: record.id,
            metadata: record.metadata,
            name: record.name,
        });
    }
}

export { SampleStore };
export type { ISampleStore, SampleStorageError };
