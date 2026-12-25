import type { FeedbackAction, SongStats } from "@beets/common";
import { ApiEvents, ApiRoutes } from "@beets/common";
import { isNumber, isObjectLike, isString, sortBy } from "lodash-es";
import { config } from "@/config";
import { ApiEvents as ApiEventsService } from "@/utilities/api-events";

/** Browser-local interaction history; never sent over the application interface. */
type SongInteractionRecord = {
    disliked: boolean;
    lastListenAt: number;
    liked: boolean;
};

type SongInteractionStore = Record<string, SongInteractionRecord>;

const STORAGE_KEY = "beets:song-interactions";

const LISTEN_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes

const MAX_STORED_SONGS = 100;

class SongStatsService {
    static #committed = new Map<string, SongInteractionRecord>();

    static #pending = new Map<string, Promise<void>>();

    static readonly DEFAULT_STATS: SongStats = {
        dislikes: 0,
        likes: 0,
        listens: 0,
        songId: "",
    };

    static async dislike(songId: string): Promise<void> {
        const interaction = this.getInteraction(songId);

        if (interaction.disliked) {
            return;
        }

        await this.#write(songId, "dislike", { disliked: true });
    }

    static getInteraction(songId: string): SongInteractionRecord {
        const store = this.#getStore();

        return this.#normalizeInteraction(
            Object.hasOwn(store, songId) ? store[songId] : undefined
        );
    }

    static async getStats(
        songId: string,
        signal?: AbortSignal
    ): Promise<SongStats> {
        const response = await fetch(this.#getPath(songId), { signal });

        if (!response.ok) {
            throw new Error(`Song stats request failed (${response.status}).`);
        }

        const data: unknown = await response.json();

        if (!isSongStats(data) || data.songId !== songId) {
            throw new Error("Invalid song stats response.");
        }

        return data;
    }

    static async like(songId: string): Promise<void> {
        const interaction = this.getInteraction(songId);

        if (interaction.liked) {
            return;
        }

        await this.#write(songId, "like", { liked: true });
    }

    static async listen(songId: string): Promise<void> {
        const interaction = this.getInteraction(songId);
        const now = Date.now();

        if (now - interaction.lastListenAt < LISTEN_COOLDOWN_MS) {
            return;
        }

        await this.#write(songId, "listen", { lastListenAt: now });
    }

    static subscribe(songId: string, onChange: () => void): () => void {
        return ApiEventsService.subscribe(
            `${config.API_URL}${ApiRoutes.songStatsEvents(songId)}`,
            ApiEvents.SongStats,
            (change) => {
                if (
                    change != null &&
                    typeof change === "object" &&
                    !Array.isArray(change) &&
                    "songId" in change &&
                    change.songId === songId
                ) {
                    onChange();
                }
            }
        );
    }

    static #getPath(songId: string) {
        return `${config.API_URL}${ApiRoutes.songStats(songId)}`;
    }

    static #getStore(): SongInteractionStore {
        const store = new Map<string, SongInteractionRecord>();

        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed: unknown = raw == null ? undefined : JSON.parse(raw);

            if (
                parsed != null &&
                typeof parsed === "object" &&
                !Array.isArray(parsed)
            ) {
                for (const [songId, value] of Object.entries(parsed)) {
                    store.set(songId, this.#normalizeInteraction(value));
                }
            }
        } catch {
            // Storage can be unavailable, or contain invalid JSON.
        }

        // Read other tabs' interactions without losing this tab's committed
        // feedback when storage is stale or an earlier persistence failed.
        for (const [songId, committed] of this.#committed) {
            const persisted = store.get(songId);

            store.set(songId, {
                disliked: committed.disliked || persisted?.disliked === true,
                lastListenAt: Math.max(
                    committed.lastListenAt,
                    persisted?.lastListenAt ?? 0
                ),
                liked: committed.liked || persisted?.liked === true,
            });
        }

        return Object.fromEntries(store);
    }

    static #normalizeInteraction(value: unknown): SongInteractionRecord {
        const record =
            value != null && typeof value === "object" && !Array.isArray(value)
                ? (value as Record<string, unknown>)
                : {};

        return {
            disliked: record.disliked === true,
            lastListenAt:
                isNumber(record.lastListenAt) &&
                Number.isFinite(record.lastListenAt) &&
                record.lastListenAt >= 0
                    ? record.lastListenAt
                    : 0,
            liked: record.liked === true,
        };
    }

    /** Returns a new store with the oldest entries evicted if the store exceeds the max size. */
    static #pruneStore(
        store: SongInteractionStore,
        currentSongId: string
    ): SongInteractionStore {
        const keys = Object.keys(store);

        if (keys.length <= MAX_STORED_SONGS) {
            return store;
        }

        const sorted = sortBy(
            keys.filter((key) => key !== currentSongId),
            (key) => store[key].lastListenAt ?? 0
        );

        const keysToRemove = new Set(
            sorted.slice(0, keys.length - MAX_STORED_SONGS)
        );

        return Object.fromEntries(
            Object.entries(store).filter(([key]) => !keysToRemove.has(key))
        );
    }

    static #saveInteraction(
        songId: string,
        partial: Partial<SongInteractionRecord>
    ): void {
        const store = this.#getStore();
        const existing = this.#normalizeInteraction(
            Object.hasOwn(store, songId) ? store[songId] : undefined
        );

        const updated = {
            ...store,
            [songId]: {
                ...existing,
                ...partial,
                lastListenAt: Math.max(
                    existing.lastListenAt,
                    partial.lastListenAt ?? 0
                ),
            },
        };
        const pruned = this.#pruneStore(updated, songId);

        this.#committed = new Map(Object.entries(pruned));

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned));
        } catch {
            // The request succeeded. Keep it committed in memory so callers
            // neither roll it back nor send it again because persistence failed.
        }
    }

    static async #write(
        songId: string,
        action: FeedbackAction,
        interaction: Partial<SongInteractionRecord>
    ): Promise<void> {
        const path = `${config.API_URL}${ApiRoutes.songStatsFeedback(songId, action)}`;
        const pending = this.#pending.get(path);

        if (pending != null) {
            return pending;
        }

        const request = (async () => {
            const response = await fetch(path, { method: "POST" });

            if (!response.ok) {
                throw new Error(
                    `Feedback request failed (${response.status}). Please retry.`
                );
            }

            this.#saveInteraction(songId, interaction);
        })();

        this.#pending.set(path, request);

        try {
            await request;
        } finally {
            this.#pending.delete(path);
        }
    }
}

/** Counters are nonnegative integers; a transport success is not a valid DTO. */
function isSongStats(value: unknown): value is SongStats {
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }

    const counter = (input: unknown): boolean =>
        isNumber(input) && Number.isSafeInteger(input) && input >= 0;

    return (
        "songId" in value &&
        isString(value.songId) &&
        !isObjectLike(value.songId) &&
        "likes" in value &&
        counter(value.likes) &&
        "dislikes" in value &&
        counter(value.dislikes) &&
        "listens" in value &&
        counter(value.listens)
    );
}

export { SongStatsService };
