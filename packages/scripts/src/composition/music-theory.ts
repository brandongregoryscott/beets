import * as Tonal from "@tonaljs/tonal";
import type { TrackSeed } from "../types/index.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";

type TheoryContext = {
    chordProgression: number[];
    mode: string;
    notesInScale: string[];

    /** Stable random seed hashed from TrackSeed.id. */
    seed: number;

    tonic: string;
};

type KeySignature = { mode: string; tonic: string };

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

class MusicTheory {
    /**
     * True when material can play over a track with no transposition. Compares
     * by parent scale, so an A minor loop fits a C major track.
     */
    static isCompatible(sample: Tonality, track: Tonality): boolean {
        const sampleParent = MusicTheory.parentMajor(sample);
        const trackParent = MusicTheory.parentMajor(track);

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

    static resolve(params: TrackSeed): TheoryContext {
        let tonic = Tonal.Scale.get("C chromatic").notes[params.key - 1];
        let mode = Tonal.Mode.names()[params.mode - 1];

        const simplified = MusicTheory.#simplifyKeySignature(tonic, mode);

        ({ mode, tonic } = simplified);

        const notesInScale = Tonal.Mode.notes(mode, tonic);

        return {
            chordProgression: params.chords,
            mode,
            notesInScale,
            seed: SeededRandom.hashString(params.id),
            tonic,
        };
    }

    /**
     * Semitones to move material into a track's key, the shorter way round;
     * null when either tonality is unknown.
     */
    static shiftFor(sample: Tonality, track: Tonality): null | number {
        const sampleParent = MusicTheory.parentMajor(sample);
        const trackParent = MusicTheory.parentMajor(track);

        if (sampleParent == null || trackParent == null) {
            return null;
        }

        const wrapped = (((trackParent - sampleParent) % 12) + 12) % 12;

        return wrapped > 6 ? wrapped - 12 : wrapped;
    }

    static #simplifyKeySignature(tonic: string, mode: string): KeySignature {
        if (mode === "ionian") {
            const enharmonic = Tonal.Note.enharmonic(tonic);
            const enharmonicKey = Tonal.Key.majorKey(enharmonic);

            if (
                Tonal.Key.majorKey(tonic).keySignature.length >=
                enharmonicKey.keySignature.length
            ) {
                return { mode: "major", tonic: enharmonic };
            }

            return { mode: "major", tonic };
        }

        if (mode === "aeolian") {
            const enharmonic = Tonal.Note.enharmonic(tonic);
            const enharmonicKey = Tonal.Key.minorKey(enharmonic);

            // Keep the existing spelling on a tie; change only to a simpler minor key.
            if (
                Tonal.Key.minorKey(tonic).keySignature.length >
                enharmonicKey.keySignature.length
            ) {
                return { mode: "minor", tonic: enharmonic };
            }

            return { mode: "minor", tonic };
        }

        return { mode, tonic };
    }
}

export { MusicTheory };
export type { TheoryContext };
