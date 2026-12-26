import type { DrumRole } from "@beets/common";

type DrumsLayer = {
    /** 0-1: how often a section ends with a fill. */
    fill?: number;

    /** Genre profile used to roll patterns, e.g. "boombap". */
    genre: string;

    /** 0-1: how far a hit may stray from its accent. 0 is a drum machine. */
    humanize?: number;

    /** Roles to play. Omit to use every role the station has samples for. */
    roles?: DrumRole[];

    /** Note value one pattern step represents; defaults to a sixteenth */
    subdiv?: string;

    /** Transport swing, 0-1. Applied to sixteenths. */
    swing?: number;

    volume?: number;
};

/** A chopped source, re-sequenced per track. */
type ChopsLayer = {
    /** Chop profile to re-sequence with, e.g. "boombap" */
    genre: string;

    /** Folder under chops/ to draw from; omit to use every chop source */
    group?: string;

    volume?: number;
};

/** A bass one-shot repitched per chord. */
type BassLayer = {
    /** Folder under one-shots/ to draw from; defaults to "bass". */
    group?: string;

    /** Step patterns, one chosen per track by seeded pick */
    patterns: string[];

    /** Pitch to transpose from when prep detected none. */
    rootPitch?: string;

    subdiv?: string;

    volume?: number;
};

/** Grid-aligned phrase loops selected by parent scale and played in active sections. */
type LoopsLayer = {
    /** Folder under loops/ to draw from; omit to use every loop */
    group?: string;

    volume?: number;
};

/** Occasional one-shots, placed by chance. The bass sample is excluded. */
type FxLayer = {
    /** Folder under one-shots/ to draw from; omit to use every one-shot */
    group?: string;

    /** 0-1: chance a section opens with a hit */
    onSection?: number;

    /** 0-1: chance any given bar picks up an extra hit */
    perBar?: number;

    volume?: number;
};

/** Ambience runs under the whole track on a free loop. */
type AmbienceLayer = {
    /** Folder under ambience/ to draw from; omit to use every ambience sample */
    group?: string;

    /** Exact ids to loop. Omit to have the seed pick one from the group. */
    sampleIds?: string[];

    /** Linear gain, not dB — ambience sits well below the music */
    volume: number;
};

/** An omitted layer is skipped. */
type StationLayers = {
    ambience?: AmbienceLayer;
    bass?: BassLayer;
    chops?: ChopsLayer;
    drums?: DrumsLayer;
    fx?: FxLayer;
    loops?: LoopsLayer;
};

/** How a station's candidate seeds are drawn. */
type StationSeeds = {
    /** Energy to draw from, 0-1 */
    energy: SeedRange;

    /** "from-loops" draws only from keys the station's loops can serve. */
    keys?: "from-loops" | string[];

    /**
     * Relative likelihood of each mode. Modes absent from this map are never
     * drawn.
     */
    modes?: Record<string, number>;

    /** Scale-degree progressions, one drawn per candidate */
    progressions: SeedProgression[];

    /** Valence to draw from, 0-1 */
    valence: SeedRange;
};

type SeedProgression = {
    /** Scale degrees, one per bar */
    degrees: number[];

    /** Relative likelihood against the other progressions; defaults to 1 */
    weight?: number;
};

type SeedRange = {
    max: number;
    min: number;
};

/** An arc of named sections, and what plays in each. */
type StationSections = {
    /**
     * Stretched to the track's length; the first and last entries always
     * survive.
     */
    arc: string[];

    /** Bars per section */
    bars: number;

    /** Which layers play in each named section */
    kinds: Record<string, SectionKind>;
};

type SectionKind = {
    /** Layer names — "drums", "bass", "chops", "loops", "ambience" */
    layers: string[];
};

type StationArrangement = {
    /** Bars of silence before the music; almost always 0. */
    intro: number;

    measures: {
        max: number;
        min: number;
    };

    /** Bars of silence after the music; almost always 0. */
    outro: number;
};

type StationConfig = {
    arrangement: StationArrangement;

    /** Canonical tempo, which the whole sample library is rendered to. */
    bpm: number;

    /** Seconds of fade at the end of a track */
    fadeOutDuration: number;

    id: string;

    layers: StationLayers;

    name: string;

    /**
     * How far a track may drift from the canonical tempo, as a fraction. Loops
     * shift in pitch to absorb it.
     */
    repitchTolerance: number;

    /** The arc a track follows; omitted means every layer plays throughout */
    sections?: StationSections;

    /** Shapes the candidates the local CLI proposes; not the station playlist. */
    seeds?: StationSeeds;
};

// eslint-disable-next-line collation/export-matches-filename
export type {
    AmbienceLayer,
    BassLayer,
    ChopsLayer,
    DrumsLayer,
    LoopsLayer,
    SeedProgression,
    StationArrangement,
    StationConfig,
    StationSections,
    StationSeeds,
};
