import { sumBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import { Envelope } from "./envelope.ts";

const SAMPLE_RATE = 44100;

describe("Envelope", () => {
    describe("describe", () => {
        it("reports a fast attack and low sustain for a percussive decay", () => {
            const samples = decay(0.4, 40);

            const result = Envelope.describe(samples, SAMPLE_RATE);

            expect(result.attackSeconds).toBeLessThan(0.02);
            expect(result.sustainRatio).toBeLessThan(0.2);
            expect(result.peak).toBeGreaterThan(0);
        });

        it("reports a slow attack and high sustain for a swelling pad", () => {
            const samples = swell(4, 1);

            const result = Envelope.describe(samples, SAMPLE_RATE);

            expect(result.attackSeconds).toBeGreaterThan(0.05);
            expect(result.sustainRatio).toBeGreaterThan(0.6);
        });

        it("measures trailing silence as tail", () => {
            const samples = concat(tone(1, 440), silence(1));

            const result = Envelope.describe(samples, SAMPLE_RATE);

            expect(result.tailSeconds).toBeGreaterThan(0.8);
        });
    });
});

function concat(...parts: Float32Array[]): Float32Array {
    const total = sumBy(parts, (part) => part.length);
    const samples = new Float32Array(total);
    let offset = 0;

    parts.forEach((part) => {
        samples.set(part, offset);
        offset += part.length;
    });

    return samples;
}

/** Broadband burst with an exponential decay — stands in for a drum hit. */
function decay(seconds: number, rate: number): Float32Array {
    const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

    for (let index = 0; index < samples.length; index += 1) {
        const time = index / SAMPLE_RATE;
        // deterministic pseudo-noise, so the test never flakes
        const noise = Math.sin(index * 12.9898) * 43758.5453;

        samples[index] = (noise - Math.floor(noise)) * 2 - 1;
        samples[index] *= Math.exp(-rate * time);
    }

    return samples;
}

function silence(seconds: number): Float32Array {
    return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
}

function swell(seconds: number, frequencyRatio: number): Float32Array {
    const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
    const attack = samples.length * 0.25;

    for (let index = 0; index < samples.length; index += 1) {
        const time = index / SAMPLE_RATE;
        const gain = Math.min(1, index / attack);

        samples[index] =
            Math.sin(2 * Math.PI * 220 * frequencyRatio * time) * gain;
    }

    return samples;
}

function tone(seconds: number, frequency: number): Float32Array {
    const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

    for (let index = 0; index < samples.length; index += 1) {
        samples[index] = Math.sin(
            (2 * Math.PI * frequency * index) / SAMPLE_RATE
        );
    }

    return samples;
}
