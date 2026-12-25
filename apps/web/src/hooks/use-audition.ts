import type { PreparedSample } from "@beets/common";
import { useCallback, useSyncExternalStore } from "react";
import type {
    AuditionPlaybackOptions,
    AuditionSnapshot,
} from "@/audio/sample-audition";
import { SampleAudition } from "@/audio/sample-audition";

type AuditionState = {
    /** Starts a sample, replacing whatever was playing */
    play: (sample: PreparedSample, options?: AuditionPlaybackOptions) => void;

    playAgainstDrone: (
        sample: PreparedSample,
        key: string,
        mode: null | string
    ) => void;

    stop: () => void;

    /** Plays a sample, or stops it if it is the one already playing */
    toggle: (sample: PreparedSample, options?: AuditionPlaybackOptions) => void;
} & AuditionSnapshot;

/** Subscribes to the SampleAudition singleton. */
function useAudition(): AuditionState {
    const state = useSyncExternalStore(subscribe, getState, getState);

    const play = useCallback(
        (sample: PreparedSample, options?: AuditionPlaybackOptions) => {
            void SampleAudition.play(sample, options);
        },
        []
    );

    const stop = useCallback(() => {
        SampleAudition.stop();
    }, []);

    const toggle = useCallback(
        (sample: PreparedSample, options?: AuditionPlaybackOptions) => {
            void SampleAudition.toggle(sample, options);
        },
        []
    );

    const playAgainstDrone = useCallback(
        (sample: PreparedSample, key: string, mode: null | string) => {
            void SampleAudition.playAgainstDrone(sample, key, mode);
        },
        []
    );

    return { ...state, play, playAgainstDrone, stop, toggle };
}

function getState(): AuditionSnapshot {
    return SampleAudition.state;
}

function subscribe(listener: () => void): () => void {
    return SampleAudition.subscribe(listener);
}

export { useAudition };
