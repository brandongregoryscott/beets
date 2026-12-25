import type { ListenerCount } from "@beets/common";

interface IListenerPresence {
    count(station?: string): ListenerCount;
    join(station: string, sink: ListenerSink): () => void;
}

type ListenerSink = (count: ListenerCount) => void;

class ListenerPresence implements IListenerPresence {
    #stations = new Map<string, Set<ListenerSink>>();

    count(station?: string): ListenerCount {
        if (station != null) {
            return { count: this.#stations.get(station)?.size ?? 0, station };
        }

        let count = 0;

        for (const members of this.#stations.values()) {
            count += members.size;
        }

        return { count };
    }

    join(station: string, sink: ListenerSink): () => void {
        const members = this.#stations.get(station) ?? new Set<ListenerSink>();

        // Each registration counts independently, even with the same callback.
        const member: ListenerSink = (count) => sink(count);

        members.add(member);
        this.#stations.set(station, members);
        this.#publish(station);

        return () => {
            if (!members.delete(member)) {
                return;
            }

            if (members.size === 0) {
                this.#stations.delete(station);
            }

            this.#publish(station);
        };
    }

    #publish(station: string): void {
        for (const sink of [...(this.#stations.get(station) ?? [])]) {
            sink(this.count(station));
        }
    }
}

export { ListenerPresence };
export type { IListenerPresence };
