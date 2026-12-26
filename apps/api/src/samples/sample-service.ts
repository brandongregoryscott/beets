import type { Sample } from "@beets/common";
import { SongDocument } from "@beets/common";
import Task from "true-myth/task";
import type { ISampleStore, SampleStorageError } from "./sample-store.js";

interface ISampleService {
    getAudioUrl(
        id: unknown,
        signal: AbortSignal
    ): Task<string, GetSampleAudioError>;
    list(): Task<Sample[], ListSamplesError>;
}

type ListSamplesError = SampleStorageError;

type GetSampleAudioError = { kind: "invalid-sample-id" } | SampleStorageError;

class SampleService implements ISampleService {
    constructor(readonly store: ISampleStore) {}

    getAudioUrl(
        id: unknown,
        signal: AbortSignal
    ): Task<string, GetSampleAudioError> {
        return SongDocument.validId(id)
            ? this.store.getAudioUrl(id, signal)
            : Task.reject({ kind: "invalid-sample-id" });
    }

    list(): Task<Sample[], ListSamplesError> {
        return this.store.list();
    }
}

export { SampleService };
export type { GetSampleAudioError, ISampleService, ListSamplesError };
