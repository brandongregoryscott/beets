import { isEmpty } from "lodash-es";

type EnvelopeShape = {
    /** Seconds from start until the signal first reaches 80% of its peak */
    attackSeconds: number;

    /** Peak RMS across the whole signal */
    peak: number;

    /** Fraction of windows sitting above 30% of the peak */
    sustainRatio: number;

    /** Seconds of trailing audio below -60 dB relative to the peak */
    tailSeconds: number;
};

const ATTACK_THRESHOLD = 0.8;

const SILENCE_DB = -60;

const SUSTAIN_THRESHOLD = 0.3;

const WINDOW_SAMPLES = 512;

/** Coarse RMS envelope and the shape numbers the fit classifier needs. */
class Envelope {
    static describe(samples: Float32Array, sampleRate: number): EnvelopeShape {
        const rms = Envelope.rms(samples);

        if (isEmpty(rms)) {
            return {
                attackSeconds: 0,
                peak: 0,
                sustainRatio: 0,
                tailSeconds: 0,
            };
        }

        const secondsPerWindow = WINDOW_SAMPLES / sampleRate;
        const peak = rms.reduce((max, value) => Math.max(max, value), 0);

        if (peak <= 0) {
            return {
                attackSeconds: 0,
                peak: 0,
                sustainRatio: 0,
                tailSeconds: rms.length * secondsPerWindow,
            };
        }

        const attackIndex = rms.findIndex(
            (value) => value >= peak * ATTACK_THRESHOLD
        );
        const sustained = rms.filter(
            (value) => value >= peak * SUSTAIN_THRESHOLD
        ).length;
        const silenceFloor = peak * 10 ** (SILENCE_DB / 20);

        let lastAudible = rms.length - 1;

        while (lastAudible >= 0 && rms[lastAudible] < silenceFloor) {
            lastAudible -= 1;
        }

        return {
            attackSeconds: Math.max(0, attackIndex) * secondsPerWindow,
            peak,
            sustainRatio: sustained / rms.length,
            tailSeconds: (rms.length - 1 - lastAudible) * secondsPerWindow,
        };
    }

    /** Root-mean-square amplitude per non-overlapping window. */
    static rms(samples: Float32Array): number[] {
        const windows: number[] = [];

        for (let start = 0; start < samples.length; start += WINDOW_SAMPLES) {
            const end = Math.min(start + WINDOW_SAMPLES, samples.length);
            let sum = 0;

            for (let index = start; index < end; index += 1) {
                sum += samples[index] * samples[index];
            }

            windows.push(Math.sqrt(sum / (end - start)));
        }

        return windows;
    }
}

export { Envelope };
