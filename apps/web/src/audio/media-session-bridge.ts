import type { CompiledTrack } from "@beets/common";

/** Browser Media Session integration. */
type MediaSessionActions = {
    onPause: () => void;
    onPlay: () => void;
};

class MediaSessionBridge {
    clear(): void {
        if (!("mediaSession" in navigator)) {
            return;
        }

        navigator.mediaSession.playbackState = "none";
        navigator.mediaSession.metadata = null;
        this.#setPositionState();
    }

    setActions(actions: MediaSessionActions): void {
        if (!("mediaSession" in navigator)) {
            return;
        }

        navigator.mediaSession.setActionHandler("pause", () => {
            actions.onPause();
        });

        navigator.mediaSession.setActionHandler("play", () => {
            actions.onPlay();
        });
    }

    /** Also marks the session as playing, which keeps the OS controls visible. */
    setTrack(track: CompiledTrack): void {
        if (!("mediaSession" in navigator)) {
            return;
        }

        navigator.mediaSession.metadata = new MediaMetadata({
            artist: "beets",
            title: track.title,
        });
        navigator.mediaSession.playbackState = "playing";
    }

    updatePosition(seconds: number, track: CompiledTrack): void {
        if (!("mediaSession" in navigator)) {
            return;
        }

        const length = track.durationSeconds;

        this.#setPositionState({
            duration: length,
            position: Math.max(0, Math.min(length, seconds)),
        });
    }

    #setPositionState(state?: MediaPositionState): void {
        try {
            navigator.mediaSession.setPositionState?.(state);
        } catch {
            // OS position reporting is optional and must not interrupt audio or UI updates.
        }
    }
}

export { MediaSessionBridge };
