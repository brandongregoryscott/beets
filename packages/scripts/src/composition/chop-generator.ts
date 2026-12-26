import { compact } from "lodash-es";
import type { SeededRandom } from "../utilities/seeded-random.ts";
import type { ChopProfile } from "./chop-profiles.ts";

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

/**
 * Re-sequences a chopped source into a new groove, mostly playing each step's
 * natural slice so the phrase stays recognisable.
 */
class ChopGenerator {
    static generate(options: ChopGenerateOptions): ChopHit[] {
        const { profile, random, sliceCount, steps } = options;

        if (sliceCount <= 0 || steps <= 0) {
            return [];
        }

        const positions = ChopGenerator.rollPositions({
            profile,
            random,
            steps,
        });

        let previous: null | number = null;

        return positions.map((step) => {
            const slice = ChopGenerator.pickSlice({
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
            return ChopGenerator.naturalSlice(step, steps, sliceCount);
        }

        return random.nextInt(0, sliceCount - 1);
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

export { ChopGenerator };
