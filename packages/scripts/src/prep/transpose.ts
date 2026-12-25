const NOTE_NAMES = [
    "C",
    "Db",
    "D",
    "Eb",
    "E",
    "F",
    "Gb",
    "G",
    "Ab",
    "A",
    "Bb",
    "B",
];

/** Both spellings, so a detected "C#" resolves as well as a written "Db". */
const NOTE_OFFSETS: Record<string, number> = {
    A: 9,
    "A#": 10,
    Ab: 8,
    B: 11,
    Bb: 10,
    C: 0,
    "C#": 1,
    D: 2,
    "D#": 3,
    Db: 1,
    E: 4,
    Eb: 3,
    F: 5,
    "F#": 6,
    G: 7,
    "G#": 8,
    Gb: 6,
};

class Transpose {
    /** Semitones from one pitch class to another, in 0-11. */
    static between(from: string, to: string): null | number {
        const fromOffset = NOTE_OFFSETS[from];
        const toOffset = NOTE_OFFSETS[to];

        if (fromOffset == null || toOffset == null) {
            return null;
        }

        return (((toOffset - fromOffset + 12) % 12) + 12) % 12;
    }

    /** The pitch class `semitones` above (or below) a key. */
    static shift(key: string, semitones: number): null | string {
        const offset = NOTE_OFFSETS[key];

        if (offset == null) {
            return null;
        }

        return NOTE_NAMES[(((offset + semitones) % 12) + 12) % 12];
    }
}

export { Transpose };
