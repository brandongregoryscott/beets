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

class ChopProfiles {
    static forGenre(genre: string): ChopProfile | undefined {
        return PROFILES[genre];
    }

    static get names(): string[] {
        return Object.keys(PROFILES);
    }
}

export { ChopProfiles };
export type { ChopProfile };
