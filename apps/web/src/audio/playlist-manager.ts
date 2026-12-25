import type { CompiledTrack } from "@beets/common";
import { isEmpty } from "lodash-es";

/** Track queue, independent of audio and timing. */
class PlaylistManager {
    #currentIndex: number | undefined;

    #playlist: CompiledTrack[] = [];

    addTrack(track: CompiledTrack): void {
        this.#playlist.push(track);
    }

    advance(): number {
        if (isEmpty(this.#playlist)) {
            return -1;
        }

        const nextIndex =
            this.#currentIndex != null
                ? (this.#currentIndex + 1) % this.#playlist.length
                : 0;

        this.#currentIndex = nextIndex;

        return nextIndex;
    }

    clear(): void {
        this.#playlist = [];
        this.#currentIndex = undefined;
    }

    getCurrentIndex(): number {
        return this.#currentIndex ?? -1;
    }

    getCurrentTrack(): CompiledTrack | undefined {
        if (this.#currentIndex != null) {
            return this.#playlist[this.#currentIndex];
        }

        return undefined;
    }

    getPlaylist(): CompiledTrack[] {
        return this.#playlist;
    }

    setIndex(index: number): void {
        this.#currentIndex = index;
    }
}

export { PlaylistManager };
