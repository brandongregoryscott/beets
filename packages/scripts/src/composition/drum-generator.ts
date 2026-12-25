import { compact, isEmpty } from "lodash-es";
import type { SeededRandom } from "../utilities/seeded-random.ts";
import type { RoleProfile } from "./drum-profiles.ts";
import { weightedIndex } from "../utilities/weighted-index.ts";

type DrumGenerateOptions = {
    profile: RoleProfile;

    random: SeededRandom;

    /** Steps to generate; the profile's bar repeats to fill it */
    steps: number;
};

type DensityOptions = {
    hits: boolean[];
    profile: RoleProfile;
    random: SeededRandom;
    weights: number[];
};

type PickByWeightOptions = {
    candidates: number[];
    random: SeededRandom;
    score: (index: number) => number;
};

/**
 * Rolls a step pattern from a role's probabilities, then nudges it into the
 * profile's density band.
 */
class DrumGenerator {
    /** Generates a pattern as a scribbletune string. */
    static generate(options: DrumGenerateOptions): string {
        const hits = DrumGenerator.generateHits(options);

        return hits.map((hit) => (hit ? "x" : "-")).join("");
    }

    /**
     * A busier bar for the end of a phrase, rolled from the same probabilities.
     */
    static generateFill(options: DrumGenerateOptions): string {
        const { profile, random, steps } = options;
        const busier: RoleProfile = {
            ...profile,
            maxDensity: Math.min(1, profile.maxDensity * 2),
            minDensity: Math.min(0.95, profile.maxDensity * 1.2),
        };

        return DrumGenerator.generate({ profile: busier, random, steps });
    }

    static generateHits(options: DrumGenerateOptions): boolean[] {
        const { profile, random, steps } = options;
        const weights = Array.from(
            { length: Math.max(1, steps) },
            (_unused, index) => profile.steps[index % profile.steps.length]
        );

        const hits = weights.map((weight) => random.next() < weight);

        return enforceDensity({ hits, profile, random, weights });
    }
}

/**
 * Adds favoured steps or removes unfavoured ones until the pattern sits inside
 * the density band.
 */
function enforceDensity(options: DensityOptions): boolean[] {
    const { hits, profile, random, weights } = options;
    const result = [...hits];
    const total = result.length;

    const count = (): number => compact(result).length;

    const targetMin = Math.ceil(profile.minDensity * total);
    const targetMax = Math.floor(profile.maxDensity * total);

    while (count() < targetMin) {
        const candidate = pickByWeight({
            candidates: indicesWhere(result, false),
            random,
            score: (index) => weights[index],
        });

        if (candidate == null) {
            break;
        }

        result[candidate] = true;
    }

    while (count() > targetMax) {
        const candidate = pickByWeight({
            candidates: indicesWhere(result, true),
            random,
            // Invert, so the steps the genre cares least about go first
            score: (index) => 1 - weights[index],
        });

        if (candidate == null) {
            break;
        }

        result[candidate] = false;
    }

    return result;
}

/** Weighted choice, so density fixes stay stylistically plausible. */
function pickByWeight(options: PickByWeightOptions): null | number {
    const { candidates, random, score } = options;

    if (isEmpty(candidates)) {
        return null;
    }

    const scores = candidates.map((index) => Math.max(0.0001, score(index)));
    const index = weightedIndex(scores, random.next());

    return index == null ? null : candidates[index];
}

function indicesWhere(hits: boolean[], value: boolean): number[] {
    return hits.flatMap((hit, index) => (hit === value ? [index] : []));
}

export { DrumGenerator };
