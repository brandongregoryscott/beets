/**
 * A tempo written into a filename. Requires a literal "bpm" because packs are
 * full of other numbers.
 */
const PATTERN = /(\d{2,3})\s*bpm|bpm\s*(\d{2,3})/giu;

/** Outside this, a "tempo" is a catalogue number that happened to fit. */
const MIN_BPM = 40;

const MAX_BPM = 300;

class FilenameTempo {
    /** The first plausible tempo named in a filename, or null. */
    static parse(name: string): null | number {
        for (const match of name.matchAll(PATTERN)) {
            const digits = match[1] ?? match[2];
            const bpm = digits == null ? Number.NaN : Number(digits);

            if (bpm >= MIN_BPM && bpm <= MAX_BPM) {
                return bpm;
            }
        }

        return null;
    }
}

export { FilenameTempo };
