import type { Sample } from "@beets/common";
import { SongDocument } from "@beets/common";
import { Inject, Injectable } from "@nestjs/common";
import Task from "true-myth/task";
import type { SampleStorageError } from "./sample-store.js";
import { SampleStore } from "./sample-store.js";

type ListSamplesError = SampleStorageError;

type GetSampleAudioError = { kind: "invalid-sample-id" } | SampleStorageError;

@Injectable()
class SampleService {
    constructor(@Inject(SampleStore) readonly store: SampleStore) {}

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
export type { GetSampleAudioError, ListSamplesError };
