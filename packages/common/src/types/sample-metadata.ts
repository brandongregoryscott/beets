import type { DrumRole } from "../playback/drum-role.js";
import type { ObjectValues } from "../playback/object-values.js";

/** Sample metadata retained by preparation and consumed by generation. */
type SampleMetadata = {
    /** Drum bank inferred from the source folder. */
    bank?: string;
    /** Length in bars at the canonical tempo, or null for one-shots. */
    bars: null | number;
    /** Exact rendered duration in seconds. */
    duration: number;
    /** How prep classified the audio. A declared sample type takes precedence. */
    fit: FitLabel;
    fitConfidence: number;
    /** Prep operation. Loop finds a loop point without a target duration. */
    fitStrategy: FitStrategy;
    /** Attenuation in decibels applied to ambience during prep. */
    gain?: number;
    /** Source folder for a loop or chop. */
    group?: string;
    key: null | string;
    keyConfidence: number;
    mode: null | string;
    /** Root pitch class of a one-shot, when available. */
    pitch?: null | string;
    role?: DrumRole;
    /** Offline pitch shift from the source, preserving the canonical bar length. */
    semitones?: number;
    /** Onset offsets in seconds, snapped to the sixteenth grid. */
    slices?: number[];
    tags: string[];
    /** Source category. Ambience loops freely without a tempo or key relationship. */
    type: SampleType;
    /** Source sample ID for a pitched variant. */
    variantOf?: string;
};

type FitLabel = ObjectValues<typeof FitLabels>;

type FitStrategy = ObjectValues<typeof FitStrategies>;

type SampleType = ObjectValues<typeof SampleTypes>;

const FitLabels = {
    Ambience: "ambience",
    NearMiss: "near-miss",
    OneShot: "one-shot",
    Rhythmic: "rhythmic",
    Texture: "texture",
} as const;

const FitStrategies = {
    Loop: "loop",
    Stretch: "stretch",
    TrimCrossfade: "trim-crossfade",
    TrimFade: "trim-fade",
} as const;

const SampleTypes = {
    Ambience: "ambience",
    ChopSource: "chop-source",
    Loop: "loop",
    OneShot: "one-shot",
} as const;

export type { FitLabel, FitStrategy, SampleMetadata, SampleType };
export { FitLabels, FitStrategies, SampleTypes };
