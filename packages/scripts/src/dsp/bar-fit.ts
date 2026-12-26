import type { FitLabel, FitStrategy, SampleType } from "@beets/common";

type TempoFitOptions = {
    duration: number;

    /** Tempo the file states in its own name */
    sourceBpm: number;

    /** The station's canonical tempo */
    targetBpm: number;
};

type BarCandidate = {
    bars: number;

    /** Actual duration divided by target; 1 means already exact */
    ratio: number;

    /** Exact duration this bar count implies at the target tempo */
    targetDuration: number;
};

type Classification = {
    bars: null | number;
    confidence: number;
    label: FitLabel;
    strategy: FitStrategy;
};

type PickLabelOptions = {
    drift: number;
    isRhythmic: boolean;
    isSustained: boolean;
};

type ClassifyOptions = {
    attackSeconds: number;
    duration: number;
    onsetCount: number;
    periodicity: number;

    /** Tempo the file states in its own name, when it states one */
    sourceBpm?: null | number;

    sustainRatio: number;
    targetBpm: number;

    /** Declared type from the file's location; overrides inference */
    type?: SampleType;
};

const BEATS_PER_BAR = 4;

/** Bar counts a curated loop plausibly is. 12 covers a blues phrase. */
const BAR_CANDIDATES = [1, 2, 3, 4, 6, 8, 12, 16];

/** Within this much of an exact bar length, stretching is inaudible. */
const NEAR_MISS_TOLERANCE = 0.06;

/** Beyond this, stretching smears the sound; cut a section out instead. */
const MAX_STRETCH = 0.25;

/** Tempo relationships that are the same music counted differently. */
const OCTAVES = [0.25, 0.5, 1, 2, 4];

/** How close a stated tempo has to land on a whole bar to be believed. */
const INTEGER_TOLERANCE = 0.06;

/** High, but not 1: a stated tempo can still be wrong. */
const STATED_TEMPO_CONFIDENCE = 0.95;

const RHYTHMIC_MIN_ONSETS = 4;

const RHYTHMIC_MIN_PERIODICITY = 0.5;

const ONE_SHOT_MAX_ATTACK_SECONDS = 0.05;

const ONE_SHOT_MAX_ONSETS = 2;

const ONE_SHOT_MAX_SUSTAIN = 0.15;

const TEXTURE_MAX_ONSETS = 3;

const TEXTURE_MIN_ATTACK_SECONDS = 0.05;

const TEXTURE_MIN_SUSTAIN = 0.6;

/** Turns envelope and onset measurements into a fit decision. */
class BarFit {
    /** Seconds per bar in 4/4 at the given tempo. */
    static barDuration(bpm: number): number {
        return (BEATS_PER_BAR * 60) / bpm;
    }

    /** The plausible bar count whose exact length is nearest the actual. */
    static bestCandidate(duration: number, bpm: number): BarCandidate {
        return BarFit.candidates(duration, bpm).reduce((best, candidate) =>
            Math.abs(candidate.ratio - 1) < Math.abs(best.ratio - 1)
                ? candidate
                : best
        );
    }

    static candidates(duration: number, bpm: number): BarCandidate[] {
        const barDuration = BarFit.barDuration(bpm);

        return BAR_CANDIDATES.map((bars) => {
            const targetDuration = bars * barDuration;

            return { bars, ratio: duration / targetDuration, targetDuration };
        });
    }

    static classify(options: ClassifyOptions): Classification {
        const {
            attackSeconds,
            duration,
            onsetCount,
            periodicity,
            sourceBpm,
            sustainRatio,
            targetBpm,
            type,
        } = options;

        // Background texture has no tempo or key, so it only needs a clean loop
        // point.
        if (type === "ambience") {
            return {
                bars: null,
                confidence: 1,
                label: "ambience",
                strategy: "loop",
            };
        }

        // A tempo in the filename decides the bar count.
        const stated =
            sourceBpm == null
                ? null
                : BarFit.fromTempo({ duration, sourceBpm, targetBpm });
        const candidate = stated ?? BarFit.bestCandidate(duration, targetBpm);
        const drift = Math.abs(candidate.ratio - 1);

        // Not a duration test: a piano note can ring for six bars and still be
        // a one-shot.
        if (
            type === "one-shot" ||
            (onsetCount <= ONE_SHOT_MAX_ONSETS &&
                sustainRatio < ONE_SHOT_MAX_SUSTAIN &&
                attackSeconds < ONE_SHOT_MAX_ATTACK_SECONDS)
        ) {
            return {
                bars: null,
                // Declared types get full confidence; inferred ones get 0.9.
                confidence: type === "one-shot" ? 1 : 0.9,
                label: "one-shot",
                strategy: "trim-fade",
            };
        }

        const isRhythmic =
            periodicity >= RHYTHMIC_MIN_PERIODICITY &&
            onsetCount >= RHYTHMIC_MIN_ONSETS;
        const isSustained =
            onsetCount <= TEXTURE_MAX_ONSETS &&
            sustainRatio >= TEXTURE_MIN_SUSTAIN &&
            attackSeconds >= TEXTURE_MIN_ATTACK_SECONDS;

        // Too far off to stretch. Only sustained material is safe to cut.
        if (drift > MAX_STRETCH && candidate.ratio > 1) {
            return {
                bars: candidate.bars,
                confidence: isSustained ? 0.8 : 0.2,
                label: isSustained ? "texture" : "rhythmic",
                strategy: "trim-crossfade",
            };
        }

        // Too short to stretch, and padding would leave an audible hole, so
        // keep its own length.
        if (drift > MAX_STRETCH) {
            return {
                bars: null,
                confidence: 0.2,
                label: "one-shot",
                strategy: "trim-fade",
            };
        }

        // Confidence falls as the stretch grows, unless a stated tempo fixed
        // the bar count.
        return {
            bars: candidate.bars,
            confidence:
                stated == null
                    ? stretchConfidence(drift)
                    : STATED_TEMPO_CONFIDENCE,
            label: pickLabel({ drift, isRhythmic, isSustained }),
            strategy: "stretch",
        };
    }

    /**
     * The bar count a stated tempo implies, or null when it does not add up.
     * Handles half-time: a 170bpm loop on a 90bpm station is counted in half as
     * many bars.
     */
    static fromTempo(options: TempoFitOptions): BarCandidate | null {
        const { duration, sourceBpm, targetBpm } = options;

        if (sourceBpm <= 0 || targetBpm <= 0 || duration <= 0) {
            return null;
        }

        const barsAtSource = duration / BarFit.barDuration(sourceBpm);

        // The stated tempo must describe a whole number of bars.
        if (!isNearInteger(barsAtSource)) {
            return null;
        }

        // Only powers of two: half-time and double-time are the same music.
        const factor = OCTAVES.reduce((best, candidate) =>
            Math.abs(sourceBpm * candidate - targetBpm) <
            Math.abs(sourceBpm * best - targetBpm)
                ? candidate
                : best
        );
        const bars = Math.round(barsAtSource) * factor;

        if (!isNearInteger(bars) || bars < 1) {
            return null;
        }

        const targetDuration = bars * BarFit.barDuration(targetBpm);

        return {
            bars: Math.round(bars),
            ratio: duration / targetDuration,
            targetDuration,
        };
    }
}

/**
 * Falls from 1 at an exact fit to 0.5 at the near-miss tolerance, then to 0 at
 * the stretch ceiling.
 */
function isNearInteger(value: number): boolean {
    return Math.abs(value - Math.round(value)) <= INTEGER_TOLERANCE;
}

function stretchConfidence(drift: number): number {
    if (drift <= NEAR_MISS_TOLERANCE) {
        return 1 - drift / NEAR_MISS_TOLERANCE / 2;
    }

    const reach =
        (drift - NEAR_MISS_TOLERANCE) / (MAX_STRETCH - NEAR_MISS_TOLERANCE);

    return Math.max(0, 0.5 * (1 - reach));
}

function pickLabel(options: PickLabelOptions): FitLabel {
    const { drift, isRhythmic, isSustained } = options;

    if (isRhythmic) {
        return "rhythmic";
    }

    if (isSustained) {
        return "texture";
    }

    return drift <= NEAR_MISS_TOLERANCE ? "near-miss" : "rhythmic";
}

export { BarFit };
