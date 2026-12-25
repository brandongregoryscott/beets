import { clamp as clamp2 } from "lodash-es";
import type { SeededRandom } from "../utilities/seeded-random.ts";

type VelocityOptions = {
    /** 0-1: how far a hit may stray from its accent */
    humanize: number;

    random: SeededRandom;

    /** Step within the bar */
    step: number;

    /** Steps in the bar */
    steps: number;
};

/**
 * Per-step velocity: downbeat loudest, then backbeats, then offbeats and
 * sixteenths.
 */
const ACCENTS = [
    1, 0.55, 0.7, 0.55, 0.92, 0.55, 0.7, 0.6, 0.95, 0.55, 0.7, 0.55, 0.9, 0.55,
    0.72, 0.65,
];

class DrumDynamics {
    /**
     * Jitter is a fraction of the accent, so loud hits vary more than ghost
     * notes.
     */
    static velocityFor(options: VelocityOptions): number {
        const { humanize, random, step, steps } = options;
        const accent = ACCENTS[step % ACCENTS.length];

        // The last sixteenth of a bar leans quiet; it is a pickup, not a hit
        const tail = step === steps - 1 ? 0.85 : 1;
        const jitter = humanize === 0 ? 0 : (random.next() * 2 - 1) * humanize;

        return clamp(accent * tail * (1 + jitter));
    }
}

function clamp(value: number): number {
    return clamp2(value, 0.05, 1);
}

export { DrumDynamics };
