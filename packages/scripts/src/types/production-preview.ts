import type { DrumRole } from "@beets/common";

type BassLine = {
    /** The step pattern this seed drew, as scribbletune notation */
    pattern: string;

    /** How many patterns the seed chose between */
    patternCount: number;

    /** How many one-shots the layer could have drawn from */
    poolSize: number;

    /** The pitch the sample itself is at, which transposes are measured from */
    rootPitch: string;

    /** The root each bar is transposed to, one per progression step */
    roots: string[];

    sampleId: string;

    /** Semitones from the sample's own pitch, one per progression step */
    transposes: number[];
};

type ChopSequence = {
    /** How many chop sources the seed could have drawn from */
    candidateCount: number;

    /** One lane per slice, so the re-sequence reads left to right */
    lanes: Record<string, string>;

    /** The source this seed actually picked */
    sampleId: string;

    sliceCount: number;

    /** Semitones the source is moved to reach the track's key, if pitched */
    transpose: number | undefined;
};

type DrumRow = {
    /** How many samples the role could have drawn from */
    candidateCount: number;

    pattern: string;

    role: DrumRole;

    /** The sample this seed actually picked */
    sampleId: string;
};

type FxHit = {
    /** Bar from the start of the music */
    measure: number;

    sampleId: string;

    /** Sixteenth within the bar */
    step: number;
};

type FxSprinkle = {
    hits: FxHit[];

    /** How many one-shots the layer could draw from */
    poolSize: number;
};

type LoopChoice = {
    /** Bar length the loop was rendered to */
    bars: number;

    /** How many loops in the group share the track's scale */
    candidateCount: number;

    /** The key it sounds in, which for a variant is a shift of its source */
    key: string;

    /** Playback rate, when the track's tempo differs from the station's */
    rate: number;

    /** How many times it repeats across the track */
    repeats: number;

    sampleId: string;
};

/** Descriptions captured by the same pass that produces playback events. */
type LayerDescriptions = {
    bass?: BassLine;
    chops?: ChopSequence;
    drums: DrumRow[];
    fx?: FxSprinkle;
    loops?: LoopChoice;
};

// eslint-disable-next-line collation/export-matches-filename
export type { BassLine, ChopSequence, DrumRow, LayerDescriptions, LoopChoice };
