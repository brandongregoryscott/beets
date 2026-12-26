import type { DrumRole } from "@beets/common";
import { DrumRoles } from "@beets/common";

type ParsedKey = {
    key: string;
    mode: "major" | "minor";
};

/**
 * A key written into a filename. Beats chroma analysis; overrides.json beats
 * it.
 */
const KEY_PATTERN =
    /(?<![A-Za-z])([A-G])([#b])?[\s_-]?(major|minor|maj|min|m)(?![A-Za-z])/giu;

/** Spelled the way MusicTheory and prep spell keys. */
const FLATS: Record<string, string> = {
    "A#": "Bb",
    "C#": "Db",
    "D#": "Eb",
    "F#": "Gb",
    "G#": "Ab",
};

/**
 * A tempo written into a filename. Requires a literal "bpm" because packs are
 * full of other numbers.
 */
const TEMPO_PATTERN = /(\d{2,3})\s*bpm|bpm\s*(\d{2,3})/giu;

/** Outside this, a "tempo" is a catalogue number that happened to fit. */
const MIN_BPM = 40;

const MAX_BPM = 300;

/**
 * Folder-name fragments that identify each role, checked in order.
 */
const ROLE_PATTERNS: [DrumRole, RegExp][] = [
    [DrumRoles.ClosedHat, /closed.*(hat|hh)|\bch\b|closedhat/],
    [DrumRoles.OpenHat, /open.*(hat|hh)|\boh\b|openhat/],
    [DrumRoles.Kick, /kick|\bbd\b|bassdrum/],
    [DrumRoles.Snare, /snare|\bsd\b|\bsnr\b/],
    [DrumRoles.Clap, /clap/],
    [DrumRoles.Rimshot, /rim|sidestick/],
    [DrumRoles.Ride, /ride/],
    [DrumRoles.Crash, /crash|cymbal/],
    [DrumRoles.Tom, /tom/],
    [DrumRoles.Shaker, /shaker|tamb/],
    [DrumRoles.Percussion, /perc/],
    // A bare "hat" or "hh" is a closed hat by convention
    [DrumRoles.ClosedHat, /hat|\bhh\b/],
];

/** Reads musical details out of source file and folder names. */
class SourceName {
    /** Falls back to percussion for unrecognised names. */
    static drumRole(folder: string): DrumRole {
        const lower = folder.toLowerCase();
        const match = ROLE_PATTERNS.find(([, pattern]) => pattern.test(lower));

        return match?.[0] ?? DrumRoles.Percussion;
    }

    /**
     * The first key named in a filename, since a progression starts on its
     * tonic. Bare notes are ignored: "BA-1" and "C_015" are not keys.
     */
    static key(name: string): null | ParsedKey {
        for (const match of name.matchAll(KEY_PATTERN)) {
            const parsed = keyFromMatch(match);

            if (parsed != null) {
                return parsed;
            }
        }

        return null;
    }

    /** The first plausible tempo named in a filename, or null. */
    static tempo(name: string): null | number {
        for (const match of name.matchAll(TEMPO_PATTERN)) {
            const digits = match[1] ?? match[2];
            const bpm = digits == null ? Number.NaN : Number(digits);

            if (bpm >= MIN_BPM && bpm <= MAX_BPM) {
                return bpm;
            }
        }

        return null;
    }
}

function keyFromMatch(match: RegExpMatchArray): null | ParsedKey {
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

export { SourceName };
