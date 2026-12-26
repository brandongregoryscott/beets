import type { PreparedSample } from "@beets/common";
import { isEmpty, sortBy, uniq } from "lodash-es";
import type {
    SeedProgression,
    StationConfig,
    StationSeeds,
    TrackSeed,
} from "../types/index.ts";
import { CoreUtils } from "../utilities/core-utils.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { weightedIndex } from "../utilities/weighted-index.ts";
import { KeyCompatibility } from "./key-compatibility.ts";
import { MusicTheory } from "./music-theory.ts";

/**
 * Every key and mode a TrackSeed can name, resolved through MusicTheory because
 * it rewrites some spellings.
 */
type Tonality = {
    /** TrackSeed.key, 1-12 */
    keyNum: number;

    /** Mode as the pipeline reports it: major, minor, dorian, … */
    mode: string;

    /** TrackSeed.mode, 1-7 */
    modeNum: number;

    tonic: string;
};

type ProposeOptions = {
    /** How many candidates to propose */
    count: number;

    library: Record<string, PreparedSample>;

    /** Where to start in the station's candidate space; lets you page */
    offset?: number;

    station: StationConfig;
};

type CandidateOptions = {
    index: number;
} & Pick<ProposeOptions, "library" | "station">;

const KEY_COUNT = 12;

const MODE_COUNT = 7;

/** Default mode weights. Locrian is 0 because its tonic chord is diminished. */
const DEFAULT_MODES: Record<string, number> = {
    dorian: 3,
    locrian: 0,
    lydian: 0.5,
    major: 3,
    minor: 6,
    mixolydian: 1.5,
    phrygian: 0.5,
};

const DEFAULT_SEEDS: StationSeeds = {
    energy: { max: 0.9, min: 0.3 },
    progressions: [{ degrees: [1, 6, 4, 5] }],
    valence: { max: 0.9, min: 0.3 },
};

/**
 * Every (key, mode) pair, resolved through MusicTheory because it rewrites
 * some spellings.
 */
const TONALITIES: Tonality[] = Array.from(
    { length: KEY_COUNT * MODE_COUNT },
    (_unused, index) => {
        const keyNum = (index % KEY_COUNT) + 1;
        const modeNum = Math.floor(index / KEY_COUNT) + 1;
        const context = MusicTheory.resolve({
            bpm: 90,
            chords: [1],
            energy: 0.5,
            id: "tonality",
            key: keyNum,
            mode: modeNum,
            valence: 0.5,
        });

        return { keyNum, mode: context.mode, modeNum, tonic: context.tonic };
    }
);

/** Proposes track seeds for a station, stable by recipe ID and index. */
class SeedGenerator {
    /** Whether a recipe can name this key, such as "Db major". */
    static isKey(this: void, value: unknown): boolean {
        return TONALITIES.some((tonality) => keyName(tonality) === value);
    }

    static isMode(value: string): boolean {
        return Object.hasOwn(DEFAULT_MODES, value);
    }

    static propose(options: ProposeOptions): TrackSeed[] {
        const { count, library, offset = 0, station } = options;

        return Array.from({ length: Math.max(0, count) }, (_unused, index) =>
            SeedGenerator.proposeOne({
                index: offset + index,
                library,
                station,
            })
        );
    }

    /** The candidate at one position in a station's candidate space. */
    static proposeOne(options: CandidateOptions): TrackSeed {
        const { index, library, station } = options;
        const profile = station.seeds ?? DEFAULT_SEEDS;
        const hash = CoreUtils.hashString(`${station.id}:${String(index)}`);
        const random = new SeededRandom(hash);

        const tonality = pickTonality({ library, station }, random);
        const progression = pickProgression(profile.progressions, random);
        const tolerance = station.repitchTolerance;

        return {
            bpm: Math.round(
                station.bpm * (1 + between(random, -tolerance, tolerance))
            ),
            chords: progression.degrees,
            energy: round(
                between(random, profile.energy.min, profile.energy.max)
            ),
            id: `${station.id}-${hash.toString(36)}`,
            key: tonality.keyNum,
            mode: tonality.modeNum,
            valence: round(
                between(random, profile.valence.min, profile.valence.max)
            ),
        };
    }

    /** The tonalities a station's loops can serve, by parent scale. */
    static tonalitiesFor(
        library: Record<string, PreparedSample>,
        station: StationConfig
    ): Tonality[] {
        const group = station.layers.loops?.group;
        const served = new Set(
            Object.values(library)
                .filter(
                    (sample) =>
                        sample.type === "loop" &&
                        sample.id.startsWith(`${station.id}/`) &&
                        (group == null || sample.group === group)
                )
                .flatMap((sample) => {
                    const parent = KeyCompatibility.parentMajor(sample);

                    return parent == null ? [] : [parent];
                })
        );

        return TONALITIES.filter((tonality) =>
            served.has(
                KeyCompatibility.parentMajor({
                    key: tonality.tonic,
                    mode: tonality.mode,
                }) ?? -1
            )
        );
    }
}

/** The name a recipe uses for a tonality, such as "Db major". */
function keyName(tonality: Tonality): string {
    const { mode, tonic } = tonality;

    return `${tonic} ${mode}`;
}

function pickTonality(
    options: Pick<ProposeOptions, "library" | "station">,
    random: SeededRandom
): Tonality {
    const { library, station } = options;
    const keys = station.seeds?.keys ?? "from-loops";

    const allowed =
        keys === "from-loops"
            ? SeedGenerator.tonalitiesFor(library, station)
            : TONALITIES.filter((tonality) => keys.includes(keyName(tonality)));

    // A station with no loops, or none prepped yet, still needs candidates
    const pool = !isEmpty(allowed) ? allowed : TONALITIES;
    const weights = station.seeds?.modes ?? DEFAULT_MODES;
    const weighted = pool.filter(
        (tonality) => (weights[tonality.mode] ?? 0) > 0
    );

    if (isEmpty(weighted)) {
        return random.pick(pool) ?? TONALITIES[0];
    }

    // Draw the mode first, or modes served by more keys would be overweighted.
    const mode = pickMode(weighted, weights, random);

    return (
        random.pick(weighted.filter((tonality) => tonality.mode === mode)) ??
        TONALITIES[0]
    );
}

/** Weighted choice among the modes actually available. */
function pickMode(
    pool: Tonality[],
    weights: Record<string, number>,
    random: SeededRandom
): string {
    const modes = sortBy(uniq(pool.map((tonality) => tonality.mode)));
    const index = weightedIndex(
        modes.map((mode) => weights[mode] ?? 0),
        random.next()
    );

    return modes[index ?? modes.length - 1];
}

function pickProgression(
    progressions: SeedProgression[],
    random: SeededRandom
): SeedProgression {
    const weights = progressions.map((progression) => progression.weight ?? 1);
    const index = weightedIndex(weights, random.next());

    return (
        progressions[index ?? progressions.length - 1] ??
        DEFAULT_SEEDS.progressions[0]
    );
}

function between(random: SeededRandom, min: number, max: number): number {
    return min + random.next() * (max - min);
}

function round(value: number): number {
    return Math.round(value * 1000) / 1000;
}

export { SeedGenerator };
