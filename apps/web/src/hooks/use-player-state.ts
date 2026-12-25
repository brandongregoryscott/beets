import { useSyncExternalStore } from "react";
import type { Player, PlayerState } from "@/audio/player";

const empty: PlayerState = { isPlaying: false, nowMs: 0, positionSeconds: 0 };

/** Observe a Player without claiming its callbacks or importing the audio runtime. */
function usePlayerState(player: null | Player): PlayerState {
    return usePlayerSelector(player, (state) => state);
}

const subscribeEmpty = () => () => {};

/** Select a stable value so clock ticks do not rerender unrelated editor UI. */
function usePlayerSelector<T>(
    player: null | Player,
    select: (state: PlayerState) => T
): T {
    return useSyncExternalStore(
        player?.subscribe ?? subscribeEmpty,
        () => select(player?.getSnapshot() ?? empty),
        () => select(empty)
    );
}

export { usePlayerSelector, usePlayerState };
