import { sumBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import { Chroma } from "./chroma.ts";

const SAMPLE_RATE = 44100;

describe("Chroma", () => {
    describe("pitch analysis", () => {
        describe("profile", () => {
            it("puts a 440 Hz sine in the A pitch class", () => {
                const samples = tone(2, 440);

                const result = Chroma.profile(samples, SAMPLE_RATE);
                const loudest = result.indexOf(Math.max(...result));

                expect(loudest).toBe(9);
            });
        });

        describe("estimateKey", () => {
            it("identifies a C major triad as C major", () => {
                const samples = chord(2, [261.63, 329.63, 392.0]);

                const result = Chroma.estimateKey(samples, SAMPLE_RATE);

                expect(result.key).toBe("C");
                expect(result.mode).toBe("major");
            });

            it("identifies an A minor triad as A minor", () => {
                const samples = chord(2, [220.0, 261.63, 329.63]);

                const result = Chroma.estimateKey(samples, SAMPLE_RATE);

                expect(result.key).toBe("A");
                expect(result.mode).toBe("minor");
            });

            it("returns no key and no confidence for silence", () => {
                const samples = silence(1);

                const result = Chroma.estimateKey(samples, SAMPLE_RATE);

                expect(result.key).toBeNull();
                expect(result.confidence).toBe(0);
            });
        });
    });

    function chord(seconds: number, frequencies: number[]): Float32Array {
        const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

        for (let index = 0; index < samples.length; index += 1) {
            const time = index / SAMPLE_RATE;

            samples[index] =
                sumBy(frequencies, (frequency) =>
                    Math.sin(2 * Math.PI * frequency * time)
                ) / frequencies.length;
        }

        return samples;
    }

    function silence(seconds: number): Float32Array {
        return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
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

    describe("synthetic pitch signals", () => {
        const SAMPLE_RATE = 44100;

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

        /** Deterministic pseudo-noise with an exponential decay. */
        function decay(seconds: number, rate: number): Float32Array {
            const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

            for (let index = 0; index < samples.length; index += 1) {
                const time = index / SAMPLE_RATE;
                const noise = Math.sin(index * 12.9898) * 43758.5453;

                samples[index] =
                    ((noise - Math.floor(noise)) * 2 - 1) *
                    Math.exp(-rate * time);
            }

            return samples;
        }

        function hit(seconds: number): Float32Array {
            return decay(seconds, 4);
        }

        function triad(seconds: number, frequencies: number[]): Float32Array {
            const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

            for (let index = 0; index < samples.length; index += 1) {
                const time = index / SAMPLE_RATE;

                samples[index] =
                    sumBy(frequencies, (frequency) =>
                        Math.sin(2 * Math.PI * frequency * time)
                    ) / frequencies.length;
            }

            return samples;
        }

        it("agrees on the key of a sustained triad", () => {
            const samples = triad(3, [261.63, 311.13, 392.0]);

            const result = Chroma.estimateKey(samples, SAMPLE_RATE);

            expect(result.key).toBe("C");
            expect(result.mode).toBe("minor");
        });

        it("reports no usable key for a noise burst", () => {
            const samples = concat(hit(0.05), decay(0.4, 20));

            const result = Chroma.estimateKey(samples, SAMPLE_RATE);

            // Percussive material has no key; a low confidence is the honest
            // answer and is what stops it being written into the manifest.
            expect(result.confidence).toBeLessThan(0.5);
        });
    });
});
