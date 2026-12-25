import * as Tonal from "@tonaljs/tonal";

type Tonality = {
    /** Pitch class name, e.g. "Eb" */
    key: null | string;

    /** major, minor, dorian, … */
    mode: null | string;
};

/** Semitones from a mode's tonic down to its parent major scale. */
const MODE_OFFSETS: Record<string, number> = {
    aeolian: 9,
    dorian: 2,
    ionian: 0,
    locrian: 11,
    lydian: 5,
    major: 0,
    minor: 9,
    mixolydian: 7,
    phrygian: 4,
};

/** Spelled the way prep and MusicTheory spell keys. */
const NOTES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/**
 * Compares tonalities by parent scale, so an A minor loop fits a C major track.
 */
class KeyCompatibility {
    /** True when material can play over a track with no transposition. */
    static matches(sample: Tonality, track: Tonality): boolean {
        const sampleParent = KeyCompatibility.parentMajor(sample);
        const trackParent = KeyCompatibility.parentMajor(track);

        return (
            sampleParent != null &&
            trackParent != null &&
            sampleParent === trackParent
        );
    }

    /**
     * The parent major scale as a pitch class 0-11, or null when the key or
     * mode is unknown.
     */
    static parentMajor(tonality: Tonality): null | number {
        const { key, mode } = tonality;

        if (key == null || mode == null) {
            return null;
        }

        const offset = MODE_OFFSETS[mode];
        const chroma = Tonal.Note.chroma(key);

        if (offset == null || chroma == null) {
            return null;
        }

        return (((chroma - offset) % 12) + 12) % 12;
    }

    /** Every tonality that shares a parent scale with the given one. */
    static relatives(track: Tonality): Tonality[] {
        const parent = KeyCompatibility.parentMajor(track);

        if (parent == null) {
            return [];
        }

        return Object.entries(MODE_OFFSETS)
            .filter(([mode]) => mode !== "ionian" && mode !== "aeolian")
            .map(([mode, offset]) => ({
                key: NOTES[(parent + offset) % 12],
                mode,
            }));
    }

    /**
     * Semitones to move material into a track's key, the shorter way round;
     * null when either tonality is unknown.
     */
    static shiftFor(sample: Tonality, track: Tonality): null | number {
        const sampleParent = KeyCompatibility.parentMajor(sample);
        const trackParent = KeyCompatibility.parentMajor(track);

        if (sampleParent == null || trackParent == null) {
            return null;
        }

        const wrapped = (((trackParent - sampleParent) % 12) + 12) % 12;

        return wrapped > 6 ? wrapped - 12 : wrapped;
    }
}

export { KeyCompatibility };
