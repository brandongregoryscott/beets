import type { DrumRole } from "./drum-role.js";

/** Which sample each layer resolved to during offline production. */
type ResolvedSamples = {
    /** The bed looped under the track */
    ambience?: string;

    bass?: string;

    /** The sliced source the chops layer re-sequenced */
    chops?: string;

    /** One sample per drum role */
    drums?: Partial<Record<DrumRole, string>>;

    /** One id per placed hit, in order. */
    fx?: string[];

    loops?: string;
};

export type { ResolvedSamples };
