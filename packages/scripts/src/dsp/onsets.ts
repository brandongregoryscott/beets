import { clamp, sumBy } from "lodash-es";
import { Spectrum } from "./spectrum.ts";

type Pulse = {
    strength: number;
    tempo: null | number;
};

type OnsetAnalysis = {
    /** Onset times in seconds */
    onsets: number[];

    /** 0-1; how strongly the onset envelope repeats at a single period */
    periodicity: number;

    /** Tempo implied by the strongest period, or null when none was found */
    tempo: null | number;
};

const MIN_ONSET_GAP_SECONDS = 0.03;

/**
 * Minimum share of a frame's energy that must be new, so ripple in steady
 * material is ignored.
 */
const MIN_RELATIVE_RISE = 0.02;

/**
 * Minimum height against the whole signal, so ripple in decaying material is
 * ignored.
 */
const MIN_PEAK_FRACTION = 0.05;

const THRESHOLD_MULTIPLIER = 1.5;

const THRESHOLD_WINDOW_FRAMES = 12;

/** Plausible beat periods to search when estimating a pulse. */
const MAX_TEMPO = 200;

const MIN_TEMPO = 60;

/** Onset detection by spectral flux, plus the periodicity of the envelope. */
class Onsets {
    static analyze(samples: Float32Array, sampleRate: number): OnsetAnalysis {
        const { frameSize, hopSize } = Spectrum.defaults();
        const frames = Spectrum.magnitudes(samples, { frameSize, hopSize });
        const flux = Onsets.flux(frames);
        const secondsPerFrame = hopSize / sampleRate;
        const onsets = pickPeaks(flux, relativeRise(frames), secondsPerFrame);
        const pulse = findPulse(flux, secondsPerFrame);

        return { onsets, periodicity: pulse.strength, tempo: pulse.tempo };
    }

    /** Positive spectral change between consecutive frames. */
    static flux(frames: Float32Array[]): Float32Array {
        if (frames.length < 2) {
            return new Float32Array(0);
        }

        const flux = new Float32Array(frames.length - 1);

        for (let frame = 1; frame < frames.length; frame += 1) {
            const previous = frames[frame - 1];
            const current = frames[frame];
            let sum = 0;

            for (let bin = 0; bin < current.length; bin += 1) {
                const rise = current[bin] - previous[bin];

                if (rise > 0) {
                    sum += rise;
                }
            }

            flux[frame - 1] = sum;
        }

        return flux;
    }
}

/**
 * Positive rise as a fraction of each frame's energy, so a quiet hat after a
 * loud kick still registers.
 */
function relativeRise(frames: Float32Array[]): Float32Array {
    if (frames.length < 2) {
        return new Float32Array(0);
    }

    const relative = new Float32Array(frames.length - 1);

    for (let frame = 1; frame < frames.length; frame += 1) {
        const previous = frames[frame - 1];
        const current = frames[frame];
        let rise = 0;
        let total = 0;

        for (let bin = 0; bin < current.length; bin += 1) {
            total += current[bin];

            const delta = current[bin] - previous[bin];

            if (delta > 0) {
                rise += delta;
            }
        }

        relative[frame - 1] = total > 0 ? rise / total : 0;
    }

    return relative;
}

/** Local maxima above an adaptive threshold, thinned by a minimum gap. */
function pickPeaks(
    flux: Float32Array,
    relative: Float32Array,
    secondsPerFrame: number
): number[] {
    const onsets: number[] = [];
    const globalPeak = flux.reduce((max, value) => Math.max(max, value), 0);
    const floor = globalPeak * MIN_PEAK_FRACTION;
    let lastOnsetSeconds = -Infinity;

    for (let frame = 1; frame < flux.length - 1; frame += 1) {
        const isLocalMax =
            flux[frame] >= flux[frame - 1] && flux[frame] > flux[frame + 1];

        if (!isLocalMax) {
            continue;
        }

        if (flux[frame] < floor || (relative[frame] ?? 0) < MIN_RELATIVE_RISE) {
            continue;
        }

        const from = Math.max(0, frame - THRESHOLD_WINDOW_FRAMES);
        const to = Math.min(flux.length, frame + THRESHOLD_WINDOW_FRAMES + 1);
        let localSum = 0;

        for (let index = from; index < to; index += 1) {
            localSum += flux[index];
        }

        const threshold = (localSum / (to - from)) * THRESHOLD_MULTIPLIER;

        if (flux[frame] <= threshold || threshold <= 0) {
            continue;
        }

        const seconds = frame * secondsPerFrame;

        if (seconds - lastOnsetSeconds < MIN_ONSET_GAP_SECONDS) {
            continue;
        }

        onsets.push(seconds);
        lastOnsetSeconds = seconds;
    }

    return onsets;
}

/** Autocorrelation of the onset envelope over the plausible tempo range. */
function findPulse(flux: Float32Array, secondsPerFrame: number): Pulse {
    if (flux.length < 4) {
        return { strength: 0, tempo: null };
    }

    let mean = 0;

    for (const value of flux) {
        mean += value;
    }

    mean /= flux.length;

    const centered = Float64Array.from(flux, (value) => value - mean);
    const energy = sumBy(centered, (value) => value * value);

    if (energy <= 0) {
        return { strength: 0, tempo: null };
    }

    const minLag = Math.max(1, Math.floor(60 / MAX_TEMPO / secondsPerFrame));
    const maxLag = Math.min(
        centered.length - 1,
        Math.ceil(60 / MIN_TEMPO / secondsPerFrame)
    );

    let bestLag = 0;
    let bestScore = 0;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
        let sum = 0;

        for (let index = 0; index + lag < centered.length; index += 1) {
            sum += centered[index] * centered[index + lag];
        }

        const score = sum / energy;

        if (score > bestScore) {
            bestScore = score;
            bestLag = lag;
        }
    }

    if (bestLag === 0) {
        return { strength: 0, tempo: null };
    }

    return {
        strength: clamp(bestScore, 0, 1),
        tempo: 60 / (bestLag * secondsPerFrame),
    };
}

export { Onsets };
