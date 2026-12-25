import { describe, expect, it } from "vitest";
import { Onsets } from "./onsets.ts";

const SAMPLE_RATE = 44100;

describe("Onsets", () => {
    describe("onset detection", () => {
        describe("analyze", () => {
            it("finds the pulse of a click train and reports its tempo", () => {
                // clicks every 0.5s = 120 bpm
                const samples = clickTrain(4, 0.5);

                const result = Onsets.analyze(samples, SAMPLE_RATE);

                expect(result.onsets.length).toBeGreaterThanOrEqual(6);
                expect(result.periodicity).toBeGreaterThan(0.4);
                expect(result.tempo).toBeCloseTo(120, 0);
            });

            it("reports no meaningful pulse for a steady tone", () => {
                const samples = tone(3, 220);

                const result = Onsets.analyze(samples, SAMPLE_RATE);

                expect(result.onsets.length).toBeLessThan(4);
            });

            it("returns nothing for silence", () => {
                const samples = silence(1);

                const result = Onsets.analyze(samples, SAMPLE_RATE);

                expect(result.onsets).toEqual([]);
                expect(result.periodicity).toBe(0);
                expect(result.tempo).toBeNull();
            });
        });
    });

    function clickTrain(seconds: number, interval: number): Float32Array {
        const samples = silence(seconds);
        const step = Math.floor(interval * SAMPLE_RATE);

        for (let start = 0; start < samples.length; start += step) {
            const click = decay(0.05, 120);

            for (
                let index = 0;
                index < click.length && start + index < samples.length;
                index += 1
            ) {
                samples[start + index] = click[index];
            }
        }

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

    function tone(seconds: number, frequency: number): Float32Array {
        const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

        for (let index = 0; index < samples.length; index += 1) {
            samples[index] = Math.sin(
                (2 * Math.PI * frequency * index) / SAMPLE_RATE
            );
        }

        return samples;
    }

    describe("synthetic rhythmic signals", () => {
        const SAMPLE_RATE = 44100;

        /** A bar-aligned click train: `hits` evenly spaced across `bars` at `bpm`. */
        function beatAt(bpm: number, bars: number, hits: number): Float32Array {
            const barSeconds = (4 * 60) / bpm;
            const total = barSeconds * bars;
            const samples = silence(total);
            const step = Math.floor((total / (hits * bars)) * SAMPLE_RATE);

            for (let start = 0; start + step < samples.length; start += step) {
                const burst = decay(0.05, 90);

                for (
                    let index = 0;
                    index < burst.length && start + index < samples.length;
                    index += 1
                ) {
                    samples[start + index] = burst[index];
                }
            }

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

        /**
         * Slow-attack sustained tone with harmonics, standing in for a pad. Two
         * close tones would beat and read as onsets.
         */
        function pad(seconds: number): Float32Array {
            const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
            const attack = samples.length * 0.2;

            for (let index = 0; index < samples.length; index += 1) {
                const time = index / SAMPLE_RATE;
                const gain = Math.min(1, index / attack);

                samples[index] =
                    (Math.sin(2 * Math.PI * 220 * time) * 0.6 +
                        Math.sin(2 * Math.PI * 440 * time) * 0.25 +
                        Math.sin(2 * Math.PI * 660 * time) * 0.15) *
                    gain;
            }

            return samples;
        }

        /** Two tones close enough to beat audibly. */
        function tremolo(seconds: number): Float32Array {
            const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));

            for (let index = 0; index < samples.length; index += 1) {
                const time = index / SAMPLE_RATE;

                samples[index] =
                    (Math.sin(2 * Math.PI * 220 * time) +
                        Math.sin(2 * Math.PI * 277.18 * time)) /
                    2;
            }

            return samples;
        }

        function silence(seconds: number): Float32Array {
            return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
        }

        it("finds the tempo of a click train within an octave error", () => {
            const samples = beatAt(120, 2, 8);

            const result = Onsets.analyze(samples, SAMPLE_RATE);

            // Tempo detection has the classic half/double ambiguity, which is why
            // bar count drives tempo rather than beat tracking. Assert the ratio
            // is a power of two rather than the exact value.
            const ratio = (result.tempo ?? 0) / 120;
            const octaves = Math.log2(ratio);

            expect(Math.abs(octaves - Math.round(octaves))).toBeLessThan(0.15);
        });

        it("counts tremolo as onsets — a known limit of flux detection", () => {
            // Spectral flux cannot tell beating tones from repeated hits, which
            // is why sample type comes from the folder.
            const result = Onsets.analyze(tremolo(5), SAMPLE_RATE);

            expect(result.onsets.length).toBeGreaterThan(50);
        });

        it("keeps a rhythmic loop's onsets well above a pad's", () => {
            const rhythmic = Onsets.analyze(beatAt(90, 2, 8), SAMPLE_RATE);
            const sustained = Onsets.analyze(pad(5), SAMPLE_RATE);

            expect(rhythmic.onsets.length).toBeGreaterThan(
                sustained.onsets.length + 4
            );
        });
    });
});
