import type { FeedbackAction, SongStats } from "@beets/common";
import type Result from "true-myth/result";
import { ApiIdentifiers } from "@beets/common";
import { err, ok } from "true-myth/result";
import Task from "true-myth/task";
import type { ISongStatsEvents } from "../realtime/song-stats-events.js";
import type {
    ISongStatsStore,
    SongStatsStorageError,
} from "./song-stats-store.js";

interface ISongStatsService {
    get(input: unknown): Task<SongStats, SongStatsError>;
    increment(
        input: unknown,
        action: FeedbackAction
    ): Task<SongStats, SongStatsError>;
}

type SongStatsError = { kind: "invalid-song-id" } | SongStatsStorageError;

class SongStatsService implements ISongStatsService {
    constructor(
        readonly store: ISongStatsStore,
        readonly events: ISongStatsEvents
    ) {}

    get(input: unknown): Task<SongStats, SongStatsError> {
        const id = this.#validate(input);

        return id.isErr ? Task.reject(id.error) : this.store.get(id.value);
    }

    increment(
        input: unknown,
        action: FeedbackAction
    ): Task<SongStats, SongStatsError> {
        const id = this.#validate(input);

        return id.isErr
            ? Task.reject(id.error)
            : this.store.increment(id.value, action).map((stats) => {
                  this.events.invalidate(stats.songId);

                  return stats;
              });
    }

    #validate(input: unknown): Result<string, SongStatsError> {
        return ApiIdentifiers.isSongId(input)
            ? ok(input)
            : err({ kind: "invalid-song-id" });
    }
}

export { SongStatsService };
export type { ISongStatsService, SongStatsError };
