import { sumBy } from "lodash-es";

const SAMPLE_RATE = 44100;

/** Deterministic synthetic audio for the signal analysis tests. */
class Signals {
    static readonly sampleRate = SAMPLE_RATE;

    /** A bar-aligned click train: `hits` evenly spaced in each bar at `bpm`. */
    static beatAt(bpm: number, bars: number, hits: number): Float32Array {
        const total = ((4 * 60) / bpm) * bars;
        const samples = this.silence(total);
        const step = Math.floor((total / (hits * bars)) * SAMPLE_RATE);
        const burst = this.decay(0.05, 90);

        for (let start = 0; start + step < samples.length; start += step) {
            samples.set(burst.subarray(0, samples.length - start), start);
        }

        return samples;
    }

    static chord(seconds: number, frequencies: number[]): Float32Array {
        return this.silence(seconds).map(
            (_sample, index) =>
                sumBy(frequencies, (frequency) => sine(frequency, index)) /
                frequencies.length
        );
    }

    static concat(...parts: Float32Array[]): Float32Array {
        const samples = new Float32Array(sumBy(parts, "length"));
        let offset = 0;

        parts.forEach((part) => {
            samples.set(part, offset);
            offset += part.length;
        });

        return samples;
    }

    /** Pseudo-noise with an exponential decay, standing in for a drum hit. */
    static decay(seconds: number, rate: number): Float32Array {
        return this.silence(seconds).map((_sample, index) => {
            const noise = Math.sin(index * 12.9898) * 43758.5453;

            return (
                ((noise - Math.floor(noise)) * 2 - 1) *
                Math.exp((-rate * index) / SAMPLE_RATE)
            );
        });
    }

    /**
     * Slow-attack sustained tone with harmonics, standing in for a pad. Two
     * close tones would beat and read as onsets.
     */
    static pad(seconds: number): Float32Array {
        const samples = this.silence(seconds);
        const attack = samples.length * 0.2;

        return samples.map(
            (_sample, index) =>
                (sine(220, index) * 0.6 +
                    sine(440, index) * 0.25 +
                    sine(660, index) * 0.15) *
                Math.min(1, index / attack)
        );
    }

    static silence(seconds: number): Float32Array {
        return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
    }

    static tone(seconds: number, frequency: number): Float32Array {
        return this.chord(seconds, [frequency]);
    }
}

function sine(frequency: number, index: number): number {
    return Math.sin((2 * Math.PI * frequency * index) / SAMPLE_RATE);
}

export { Signals };
