import { clamp, sortBy, sum } from "lodash-es";
import { Spectrum } from "./spectrum.ts";

type KeyEstimate = {
    /**
     * 0-1: how well the best key template fits. Not the margin over the
     * runner-up, which is misleadingly large on noise.
     */
    confidence: number;

    /** Root note name, or null when the signal carried no usable pitch */
    key: null | string;

    mode: null | string;
};

const CHROMA_FRAME_SIZE = 4096;

const CHROMA_HOP_SIZE = 2048;

const MAX_HZ = 5000;

const MIN_HZ = 55;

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

/** Krumhansl-Kessler tonal hierarchy profiles. */
const MAJOR_PROFILE = [
    6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];

const MINOR_PROFILE = [
    6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];

/** Below this a chroma is too flat to have named a pitch. */
const MIN_TONALITY = 0.35;

/**
 * Pitch-class profile and key estimate. Unreliable on percussive or sparse
 * material.
 */
class Chroma {
    /**
     * Strongest pitch class, for melodic one-shots that have a pitch but no
     * key.
     */
    static dominantPitch(
        samples: Float32Array,
        sampleRate: number
    ): null | string {
        const profile = Chroma.profile(samples, sampleRate);
        const peak = Math.max(...profile);

        // A snare spreads energy across every pitch class, so its loudest one
        // is noise.
        if (peak <= 0 || Chroma.tonality(profile) < MIN_TONALITY) {
            return null;
        }

        return NOTE_NAMES[profile.indexOf(peak)];
    }

    static estimateKey(samples: Float32Array, sampleRate: number): KeyEstimate {
        const profile = Chroma.profile(samples, sampleRate);
        const total = sum(profile);

        if (total <= 0) {
            return { confidence: 0, key: null, mode: null };
        }

        const scored = sortBy(
            NOTE_NAMES.flatMap((name, tonic) =>
                (
                    [
                        ["major", MAJOR_PROFILE],
                        ["minor", MINOR_PROFILE],
                    ] as const
                ).map(([mode, reference]) => ({
                    key: name,
                    mode,
                    score: correlate(rotate(profile, tonic), reference),
                }))
            ),
            (first) => -first.score
        );

        const [best] = scored;

        if (best.score <= 0) {
            return { confidence: 0, key: null, mode: null };
        }

        return {
            confidence: clamp(best.score, 0, 1),
            key: best.key,
            mode: best.mode,
        };
    }

    /** Energy summed into 12 pitch classes across the whole signal. */
    static profile(samples: Float32Array, sampleRate: number): number[] {
        const frames = Spectrum.magnitudes(samples, {
            frameSize: CHROMA_FRAME_SIZE,
            hopSize: CHROMA_HOP_SIZE,
        });
        const bins = new Array(12).fill(0);

        frames.forEach((magnitudes) => {
            magnitudes.forEach((magnitude, bin) => {
                const frequency = (bin * sampleRate) / CHROMA_FRAME_SIZE;

                if (frequency < MIN_HZ || frequency > MAX_HZ) {
                    return;
                }

                const midi = 69 + 12 * Math.log2(frequency / 440);
                const pitchClass = ((Math.round(midi) % 12) + 12) % 12;

                bins[pitchClass] += magnitude;
            });
        });

        return bins;
    }

    /**
     * How concentrated the chroma is: 1 for a single pitch class, 0 for noise.
     */
    static tonality(profile: number[]): number {
        const total = sum(profile);

        if (total <= 0) {
            return 0;
        }

        const entropy = profile.reduce((sum, value) => {
            const share = value / total;

            return share > 0 ? sum - share * Math.log(share) : sum;
        }, 0);

        return 1 - entropy / Math.log(profile.length);
    }
}

/** Pearson correlation, so overall loudness cannot bias the match. */

function correlate(values: number[], reference: number[]): number {
    const meanValues = sum(values) / values.length;
    const meanReference = sum(reference) / reference.length;

    let covariance = 0;
    let varianceValues = 0;
    let varianceReference = 0;

    values.forEach((value, index) => {
        const dv = value - meanValues;
        const dr = reference[index] - meanReference;

        covariance += dv * dr;
        varianceValues += dv * dv;
        varianceReference += dr * dr;
    });

    const denominator = Math.sqrt(varianceValues * varianceReference);

    return denominator === 0 ? 0 : covariance / denominator;
}

/** Rotate so the candidate tonic sits at index 0, matching the profiles. */
function rotate(profile: number[], tonic: number): number[] {
    return profile.map((_value, index) => profile[(index + tonic) % 12]);
}

export { Chroma };
