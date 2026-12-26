import type { PreparedSample } from "@beets/common";
import { useSyncExternalStore } from "react";
import type { AuditionOptions } from "@/audio/sample-audition";
import { SampleAudition } from "@/audio/sample-audition";

/** Stable callbacks, defined once because SampleAudition is a singleton. */
const controls = {
    play: (sample: PreparedSample, options?: AuditionOptions) => {
        void SampleAudition.play(sample, options);
    },
    playAgainstDrone: (
        sample: PreparedSample,
        key: string,
        mode: null | string
    ) => {
        void SampleAudition.play(sample, { drone: { key, mode } });
    },
    stop: () => SampleAudition.stop(),
    /** Plays a sample, or stops it if it is the one already playing. */
    toggle: (sample: PreparedSample, options?: AuditionOptions) => {
        void SampleAudition.toggle(sample, options);
    },
};

/** Subscribes to the SampleAudition singleton. */
function useAudition() {
    const state = useSyncExternalStore(subscribe, getState, getState);

    return { ...state, ...controls };
}

const getState = () => SampleAudition.state;

const subscribe = (listener: () => void) => SampleAudition.subscribe(listener);

export { useAudition };
