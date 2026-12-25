type ParsedKey = {
    key: string;
    mode: "major" | "minor";
};

/**
 * A key written into a filename. Beats chroma analysis; overrides.json beats
 * it.
 */
const PATTERN =
    /(?<![A-Za-z])([A-G])([#b])?[\s_-]?(major|minor|maj|min|m)(?![A-Za-z])/giu;

/** Spelled the way MusicTheory and prep spell keys. */
const FLATS: Record<string, string> = {
    "A#": "Bb",
    "C#": "Db",
    "D#": "Eb",
    "F#": "Gb",
    "G#": "Ab",
};

class FilenameKey {
    /**
     * The first key named in a filename, since a progression starts on its
     * tonic. Bare notes are ignored: "BA-1" and "C_015" are not keys.
     */
    static parse(name: string): null | ParsedKey {
        for (const match of name.matchAll(PATTERN)) {
            const parsed = FilenameKey.#fromMatch(match);

            if (parsed != null) {
                return parsed;
            }
        }

        return null;
    }

    static #fromMatch(match: RegExpMatchArray): null | ParsedKey {
        const [, note, accidental, quality] = match;

        if (note == null || quality == null) {
            return null;
        }

        // Sharps are respelled as flats, the way MusicTheory spells keys
        const spelled = `${note.toUpperCase()}${accidental ?? ""}`;
        const key = FLATS[spelled] ?? spelled;

        return {
            key,
            mode: quality.toLowerCase().startsWith("maj") ? "major" : "minor",
        };
    }
}

export { FilenameKey };
