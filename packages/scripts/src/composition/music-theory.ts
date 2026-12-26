import * as Tonal from "@tonaljs/tonal";
import type { TrackSeed } from "../types/index.ts";
import { CoreUtils } from "../utilities/core-utils.ts";

type TheoryContext = {
    chordProgression: number[];
    mode: string;
    notesInScale: string[];

    /** Stable random seed hashed from TrackSeed.id. */
    seed: number;

    tonic: string;
};

type KeySignature = { mode: string; tonic: string };

class MusicTheory {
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
            seed: CoreUtils.hashString(params.id),
            tonic,
        };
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
