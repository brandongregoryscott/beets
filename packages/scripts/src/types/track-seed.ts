type TrackSeed = {
    /** Beats per minute */
    bpm: number;

    chords: number[];

    /** Candidate energy metadata, 0–1; persisted but not used by Producer */
    energy: number;

    /** Stable id; every seeded choice in the pipeline is derived from it */
    id: string;

    /** Key as a number between 1-12 */
    key: number;

    /**
     * Musical mode
     * 1: Ionian (Major)
     * 2: Dorian
     * 3: Phrygian
     * 4: Lydian
     * 5: Mixolydian
     * 6: Aeolian (Minor)
     * 7: Locrian
     */
    mode: number;

    /** Candidate valence metadata, 0–1; persisted but not used by Producer */
    valence: number;
};

export type { TrackSeed };
