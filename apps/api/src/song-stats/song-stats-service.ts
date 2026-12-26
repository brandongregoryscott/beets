import type { FeedbackAction, SongStats } from "@beets/common";
import type Result from "true-myth/result";
import { ApiIdentifiers } from "@beets/common";
import { Inject, Injectable } from "@nestjs/common";
import { err, ok } from "true-myth/result";
import Task from "true-myth/task";
import type { SongStatsStorageError } from "./song-stats-store.js";
import { SongStatsEvents } from "../realtime/song-stats-events.js";
import { SongStatsStore } from "./song-stats-store.js";

type SongStatsError = { kind: "invalid-song-id" } | SongStatsStorageError;

@Injectable()
class SongStatsService {
    constructor(
        @Inject(SongStatsStore) readonly store: SongStatsStore,
        @Inject(SongStatsEvents) readonly events: SongStatsEvents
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
export type { SongStatsError };
