import type { DrumRole } from "@beets/common";
import { DrumRoles } from "@beets/common";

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

class DrumProfiles {
    static forGenre(genre: string): GenreProfile | undefined {
        return GENRE_PROFILES[genre];
    }

    /**
     * Falls back to percussion so an unrecognised role still generates
     * something.
     */
    static forRole(
        profile: GenreProfile,
        role: DrumRole
    ): RoleProfile | undefined {
        return profile.roles[role] ?? profile.roles[DrumRoles.Percussion];
    }

    static get names(): string[] {
        return Object.keys(GENRE_PROFILES);
    }
}

export { DrumProfiles };
export type { GenreProfile, RoleProfile };
