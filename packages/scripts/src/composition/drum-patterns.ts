import type { DrumRole } from "@beets/common";
import { DrumRoles } from "@beets/common";
import { compact, isEmpty, clamp } from "lodash-es";
import { SeededRandom } from "../utilities/seeded-random.ts";

/**
 * Per-role hit probabilities and density bounds for one genre.
 */
type RoleProfile = {
    /** Largest fraction of steps that should hit */
    maxDensity: number;

    /** Smallest fraction of steps that should hit */
    minDensity: number;

    /** Hit probability per step, one bar's worth; repeated to fill a pattern */
    steps: number[];
};

type GenreProfile = {
    name: string;
    roles: Partial<Record<DrumRole, RoleProfile>>;
};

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

type VelocityOptions = {
    /** 0-1: how far a hit may stray from its accent */
    humanize: number;

    random: SeededRandom;

    /** Step within the bar */
    step: number;

    /** Steps in the bar */
    steps: number;
};

/** Strong downbeat, lazy syncopation at step 7. */
const HIP_HOP_KICKS = [
    1.0, 0.05, 0.15, 0.1, 0.2, 0.05, 0.15, 0.5, 0.3, 0.2, 0.2, 0.4, 0.15, 0.1,
    0.25, 0.15,
];

/** Strict backbeat on steps 4 and 12. */
const HIP_HOP_SNARES = [
    0.02, 0.02, 0.02, 0.02, 1.0, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 1.0,
    0.02, 0.02, 0.02,
];

/** Steady eighths with occasional ghost notes. */
const HIP_HOP_CLOSED_HATS = [
    0.85, 0.1, 0.85, 0.1, 0.85, 0.1, 0.85, 0.1, 0.85, 0.1, 0.85, 0.1, 0.85, 0.1,
    0.85, 0.1,
];

/** Accents every half bar. */
const HIP_HOP_OPEN_HATS = [
    0.05, 0.02, 0.02, 0.02, 0.1, 0.4, 0.02, 0.02, 0.1, 0.02, 0.02, 0.02, 0.1,
    0.4, 0.02, 0.02,
];

/** Off-beat emphasis. */
const HIP_HOP_PERCUSSION = [
    0.1, 0.25, 0.1, 0.25, 0.1, 0.3, 0.1, 0.25, 0.1, 0.25, 0.1, 0.25, 0.1, 0.3,
    0.1, 0.25,
];

/** Sparser than hip-hop, punchier. */
const BOOM_BAP_KICKS = [
    1.0, 0.02, 0.05, 0.05, 0.1, 0.02, 0.05, 0.6, 0.1, 0.05, 0.1, 0.3, 0.1, 0.02,
    0.1, 0.05,
];

const BOOM_BAP_SNARES = HIP_HOP_SNARES;

/** Sparser hats, around 35% density rather than 50%. */
const BOOM_BAP_CLOSED_HATS = [
    0.6, 0.05, 0.6, 0.05, 0.6, 0.05, 0.6, 0.05, 0.6, 0.05, 0.6, 0.05, 0.6, 0.05,
    0.6, 0.05,
];

const BOOM_BAP_OPEN_HATS = [
    0.05, 0.02, 0.02, 0.02, 0.1, 0.35, 0.02, 0.02, 0.1, 0.02, 0.02, 0.02, 0.1,
    0.35, 0.02, 0.02,
];

const BOOM_BAP_PERCUSSION = [
    0.05, 0.15, 0.05, 0.15, 0.05, 0.2, 0.05, 0.2, 0.05, 0.15, 0.05, 0.15, 0.05,
    0.2, 0.05, 0.15,
];

const HIP_HOP: GenreProfile = {
    name: "Hip-Hop",
    roles: {
        [DrumRoles.ClosedHat]: {
            maxDensity: 0.55,
            minDensity: 0.38,
            steps: HIP_HOP_CLOSED_HATS,
        },
        [DrumRoles.Kick]: {
            maxDensity: 0.4,
            minDensity: 0.2,
            steps: HIP_HOP_KICKS,
        },
        [DrumRoles.OpenHat]: {
            maxDensity: 0.2,
            minDensity: 0.05,
            steps: HIP_HOP_OPEN_HATS,
        },
        [DrumRoles.Percussion]: {
            maxDensity: 0.35,
            minDensity: 0.15,
            steps: HIP_HOP_PERCUSSION,
        },
        [DrumRoles.Snare]: {
            maxDensity: 0.18,
            minDensity: 0.1,
            steps: HIP_HOP_SNARES,
        },
    },
};

const BOOM_BAP: GenreProfile = {
    name: "Boom-Bap",
    roles: {
        [DrumRoles.ClosedHat]: {
            maxDensity: 0.42,
            minDensity: 0.28,
            steps: BOOM_BAP_CLOSED_HATS,
        },
        [DrumRoles.Kick]: {
            maxDensity: 0.28,
            minDensity: 0.12,
            steps: BOOM_BAP_KICKS,
        },
        [DrumRoles.OpenHat]: {
            maxDensity: 0.18,
            minDensity: 0.05,
            steps: BOOM_BAP_OPEN_HATS,
        },
        [DrumRoles.Percussion]: {
            maxDensity: 0.25,
            minDensity: 0.1,
            steps: BOOM_BAP_PERCUSSION,
        },
        [DrumRoles.Snare]: {
            maxDensity: 0.18,
            minDensity: 0.1,
            steps: BOOM_BAP_SNARES,
        },
    },
};

const GENRE_PROFILES: Record<string, GenreProfile> = {
    boombap: BOOM_BAP,
    "hip-hop": HIP_HOP,
};

/**
 * Per-step velocity: downbeat loudest, then backbeats, then offbeats and
 * sixteenths.
 */
const ACCENTS = [
    1, 0.55, 0.7, 0.55, 0.92, 0.55, 0.7, 0.6, 0.95, 0.55, 0.7, 0.55, 0.9, 0.55,
    0.72, 0.65,
];

/**
 * Rolls a step pattern from a genre and role's probabilities, then nudges it
 * into the profile's density band.
 */
class DrumPatterns {
    /** Generates a pattern as a scribbletune string. */
    static generate(options: DrumGenerateOptions): string {
        const hits = DrumPatterns.generateHits(options);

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

        return DrumPatterns.generate({ profile: busier, random, steps });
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

    static profileForGenre(genre: string): GenreProfile | undefined {
        return GENRE_PROFILES[genre];
    }

    /**
     * Falls back to percussion so an unrecognised role still generates
     * something.
     */
    static profileForRole(
        profile: GenreProfile,
        role: DrumRole
    ): RoleProfile | undefined {
        return profile.roles[role] ?? profile.roles[DrumRoles.Percussion];
    }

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

        return clamp(accent * tail * (1 + jitter), 0.05, 1);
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
    const index = SeededRandom.weightedIndex(scores, random.next());

    return index == null ? null : candidates[index];
}

function indicesWhere(hits: boolean[], value: boolean): number[] {
    return hits.flatMap((hit, index) => (hit === value ? [index] : []));
}

export { DrumPatterns };
export type { GenreProfile, RoleProfile };
