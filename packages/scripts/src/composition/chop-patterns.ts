import { compact } from "lodash-es";
import type { SeededRandom } from "../utilities/seeded-random.ts";

/** How a genre re-sequences a chopped source. */
type ChopProfile = {
    /** 0-1: how often a step plays the slice that naturally belongs there. */
    faithfulness: number;

    /** Largest fraction of steps that carry a chop */
    maxDensity: number;

    /** Smallest fraction of steps that carry a chop */
    minDensity: number;

    name: string;

    /** Hit probability per step, one bar's worth, repeated to fill */
    steps: number[];

    /** 0-1: chance a hit repeats the slice before it. */
    stutter: number;
};

type ChopHit = {
    /** Slice index to play */
    slice: number;

    /** Step within the bar */
    step: number;
};

type ChopGenerateOptions = {
    profile: ChopProfile;

    random: SeededRandom;

    /** How many slices the source was cut into */
    sliceCount: number;

    /** Steps to generate */
    steps: number;
};

type PickSliceOptions = {
    previous: null | number;
    profile: ChopProfile;
    random: SeededRandom;
    sliceCount: number;
    step: number;
    steps: number;
};

type RollPositionsOptions = {
    profile: ChopProfile;
    random: SeededRandom;
    steps: number;
};

/** Downbeat-leaning, with the offbeats available but unlikely. */
const BOOM_BAP_STEPS = [
    0.95, 0.05, 0.35, 0.1, 0.5, 0.05, 0.3, 0.1, 0.8, 0.05, 0.35, 0.1, 0.45,
    0.05, 0.3, 0.15,
];

/** Busier and less faithful; hip-hop chops move around more. */
const HIP_HOP_STEPS = [
    0.95, 0.1, 0.45, 0.15, 0.6, 0.1, 0.4, 0.2, 0.85, 0.1, 0.45, 0.15, 0.55,
    0.15, 0.4, 0.25,
];

const PROFILES: Record<string, ChopProfile> = {
    boombap: {
        faithfulness: 0.75,
        maxDensity: 0.38,
        minDensity: 0.18,
        name: "Boom-Bap",
        steps: BOOM_BAP_STEPS,
        stutter: 0.12,
    },
    "hip-hop": {
        faithfulness: 0.6,
        maxDensity: 0.5,
        minDensity: 0.25,
        name: "Hip-Hop",
        steps: HIP_HOP_STEPS,
        stutter: 0.18,
    },
};

/**
 * Re-sequences a chopped source into a new groove, mostly playing each step's
 * natural slice so the phrase stays recognisable.
 */
class ChopPatterns {
    static generate(options: ChopGenerateOptions): ChopHit[] {
        const { profile, random, sliceCount, steps } = options;

        if (sliceCount <= 0 || steps <= 0) {
            return [];
        }

        const positions = ChopPatterns.rollPositions({
            profile,
            random,
            steps,
        });

        let previous: null | number = null;

        return positions.map((step) => {
            const slice = ChopPatterns.pickSlice({
                previous,
                profile,
                random,
                sliceCount,
                step,
                steps,
            });

            previous = slice;

            return { slice, step };
        });
    }

    /**
     * The slice at a step, assuming slices are spread evenly across the source.
     */
    static naturalSlice(
        step: number,
        steps: number,
        sliceCount: number
    ): number {
        return Math.min(
            sliceCount - 1,
            Math.floor((step / steps) * sliceCount)
        );
    }

    static pickSlice(options: PickSliceOptions): number {
        const { previous, profile, random, sliceCount, step, steps } = options;

        if (previous != null && random.next() < profile.stutter) {
            return previous;
        }

        if (random.next() < profile.faithfulness) {
            return ChopPatterns.naturalSlice(step, steps, sliceCount);
        }

        return random.nextInt(0, sliceCount - 1);
    }

    static profileForGenre(genre: string): ChopProfile | undefined {
        return PROFILES[genre];
    }

    /** Steps that carry a chop, rolled then corrected into the density band. */
    static rollPositions(options: RollPositionsOptions): number[] {
        const { profile, random, steps } = options;
        const weights = Array.from(
            { length: steps },
            (_unused, index) => profile.steps[index % profile.steps.length]
        );

        const hits = weights.map((weight) => random.next() < weight);
        const targetMin = Math.ceil(profile.minDensity * steps);
        const targetMax = Math.floor(profile.maxDensity * steps);

        while (count(hits) < targetMin) {
            const candidate = heaviest(hits, weights, false);

            if (candidate == null) {
                break;
            }

            hits[candidate] = true;
        }

        while (count(hits) > targetMax) {
            const candidate = heaviest(hits, weights, true);

            if (candidate == null) {
                break;
            }

            hits[candidate] = false;
        }

        return hits.flatMap((hit, index) => (hit ? [index] : []));
    }
}

function count(hits: boolean[]): number {
    return compact(hits).length;
}

/**
 * The most favoured step to add, or the least favoured to remove.
 * Deterministic, so a density correction cannot reorder later slice picks.
 */
function heaviest(
    hits: boolean[],
    weights: number[],
    on: boolean
): null | number {
    let best: null | number = null;

    hits.forEach((hit, index) => {
        if (hit !== on) {
            return;
        }

        if (best == null) {
            best = index;

            return;
        }

        const better = on
            ? weights[index] < weights[best]
            : weights[index] > weights[best];

        if (better) {
            best = index;
        }
    });

    return best;
}

export { ChopPatterns };
export type { ChopProfile };
