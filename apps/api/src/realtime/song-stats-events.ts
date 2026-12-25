interface ISongStatsEvents {
    invalidate(songId: string): void;
    invalidateAll(): void;
    watch(songId: string, sink: SongStatsSink): () => void;
}

type SongStatsSink = () => void;

class SongStatsEvents implements ISongStatsEvents {
    #pending = new Set<string>();

    #scheduled = false;

    #watches = new Map<string, Set<SongStatsSink>>();

    invalidate(songId: string): void {
        if (!this.#watches.has(songId)) {
            return;
        }

        this.#pending.add(songId);

        if (this.#scheduled) {
            return;
        }

        this.#scheduled = true;

        queueMicrotask(() => {
            this.#scheduled = false;

            const pending = [...this.#pending];

            this.#pending.clear();

            for (const id of pending) {
                for (const sink of [...(this.#watches.get(id) ?? [])]) {
                    sink();
                }
            }
        });
    }

    invalidateAll(): void {
        for (const songId of this.#watches.keys()) {
            this.invalidate(songId);
        }
    }

    watch(songId: string, sink: SongStatsSink): () => void {
        const watchers = this.#watches.get(songId) ?? new Set<SongStatsSink>();

        const watcher = () => sink();

        watchers.add(watcher);
        this.#watches.set(songId, watchers);
        sink();

        return () => {
            watchers.delete(watcher);

            if (watchers.size !== 0) {
                return;
            }

            this.#watches.delete(songId);
            this.#pending.delete(songId);
        };
    }
}

export { SongStatsEvents };
export type { ISongStatsEvents };
