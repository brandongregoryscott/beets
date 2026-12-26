import { describe, expect, it } from "vitest";
import { BarFit } from "./bar-fit.ts";
import { Envelope } from "./envelope.ts";
import { Onsets } from "./onsets.ts";

describe("BarFit", () => {
    describe("fit analysis", () => {
        describe("barDuration", () => {
            it("returns four beats of seconds in 4/4", () => {
                const result = BarFit.barDuration(90);

                expect(result).toBeCloseTo(2.666667, 5);
            });
        });

        describe("bestCandidate", () => {
            it("recognises an exact four-bar loop at 90 bpm", () => {
                // The real drumloop90 files: 10.666656s of 4 bars at 90 bpm
                const result = BarFit.bestCandidate(10.666656, 90);

                expect(result.bars).toBe(4);
                expect(result.ratio).toBeCloseTo(1, 4);
            });

            it("recognises an exact four-bar loop at 75 bpm", () => {
                const result = BarFit.bestCandidate(12.8, 75);

                expect(result.bars).toBe(4);
                expect(result.ratio).toBeCloseTo(1, 6);
            });

            it("picks the nearest bar count for a sound that is slightly short", () => {
                // 2 bars at 82 bpm is 5.8537s; this is 2.5% under
                const result = BarFit.bestCandidate(5.708, 82);

                expect(result.bars).toBe(2);
                expect(result.ratio).toBeLessThan(1);
            });
        });

        describe("classify", () => {
            it("keeps a real drum loop on the grid at four bars", () => {
                // drumloop90_1.mp3, measured: 86 onsets, periodicity 0.42
                const result = BarFit.classify({
                    attackSeconds: 0.035,
                    duration: 10.666656,
                    onsetCount: 86,
                    periodicity: 0.42,
                    sustainRatio: 0.12,
                    targetBpm: 90,
                });

                expect(result.bars).toBe(4);
                expect(result.strategy).toBe("stretch");
                expect(result.confidence).toBeGreaterThan(0.9);
            });

            it("opts ambience out of fitting entirely", () => {
                // Inference would call this rhythmic and stretch it; declaring
                // the type prevents that.
                const result = BarFit.classify({
                    attackSeconds: 0.221,
                    duration: 9.625,
                    onsetCount: 56,
                    periodicity: 0.2,
                    sustainRatio: 0.04,
                    targetBpm: 90,
                    type: "ambience",
                });

                expect(result.label).toBe("ambience");
                expect(result.strategy).toBe("loop");
                expect(result.bars).toBeNull();
                expect(result.confidence).toBe(1);
            });

            it("reports full confidence for a declared type, not a guess's", () => {
                const declared = BarFit.classify({
                    attackSeconds: 0.002,
                    duration: 0.4,
                    onsetCount: 1,
                    periodicity: 0.05,
                    sustainRatio: 0.12,
                    targetBpm: 90,
                    type: "one-shot",
                });
                const inferred = BarFit.classify({
                    attackSeconds: 0.002,
                    duration: 0.4,
                    onsetCount: 1,
                    periodicity: 0.05,
                    sustainRatio: 0.12,
                    targetBpm: 90,
                });

                expect(declared.confidence).toBe(1);
                expect(inferred.confidence).toBeLessThan(1);
            });

            it("honours a declared one-shot that inference would have missed", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.4,
                    duration: 2.5,
                    onsetCount: 9,
                    periodicity: 0.6,
                    sustainRatio: 0.9,
                    targetBpm: 90,
                    type: "one-shot",
                });

                expect(result.label).toBe("one-shot");
                expect(result.strategy).toBe("trim-fade");
            });

            it("trims rather than stretches when the sound is far off the grid", () => {
                // A 60s field recording is 40% off its nearest candidate (16
                // bars / 42.7s at 90bpm). No stretch survives that, so a section
                // has to be cut instead.
                const result = BarFit.classify({
                    attackSeconds: 0.4,
                    duration: 60,
                    onsetCount: 1,
                    periodicity: 0.05,
                    sustainRatio: 0.85,
                    targetBpm: 90,
                });

                expect(result.strategy).toBe("trim-crossfade");
                expect(result.label).toBe("texture");
                expect(result.confidence).toBeGreaterThan(0.5);
            });

            it("flags a low confidence when a far-off sound has transients to chop", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.004,
                    duration: 60,
                    onsetCount: 64,
                    periodicity: 0.7,
                    sustainRatio: 0.3,
                    targetBpm: 90,
                });

                expect(result.strategy).toBe("trim-crossfade");
                expect(result.confidence).toBeLessThan(0.3);
            });

            it("stretches a near-exact pad rather than cutting it", () => {
                // atempo is most forgiving on sustained material, so a small
                // nudge beats introducing a seam.
                const result = BarFit.classify({
                    attackSeconds: 0.35,
                    duration: 10.4,
                    onsetCount: 1,
                    periodicity: 0.08,
                    sustainRatio: 0.88,
                    targetBpm: 90,
                });

                expect(result.strategy).toBe("stretch");
                expect(result.label).toBe("texture");
            });

            it("stretches the ambiguous middle but reports low confidence", () => {
                // 13s at 90bpm is 18.8% off six bars: a long four-bar loop or a
                // short six-bar one? Stretch, but do not pretend to know.
                const result = BarFit.classify({
                    attackSeconds: 0.01,
                    duration: 13,
                    onsetCount: 8,
                    periodicity: 0.3,
                    sustainRatio: 0.4,
                    targetBpm: 90,
                });

                expect(result.strategy).toBe("stretch");
                expect(result.confidence).toBeLessThan(0.35);
            });

            it("calls a short single-hit decay a one-shot and does not fit it to bars", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.002,
                    duration: 0.4,
                    onsetCount: 1,
                    periodicity: 0.05,
                    sustainRatio: 0.12,
                    targetBpm: 90,
                });

                expect(result.label).toBe("one-shot");
                expect(result.strategy).toBe("trim-fade");
                expect(result.bars).toBeNull();
            });

            it("calls a long decaying note a one-shot, not a six-bar loop", () => {
                // The real piano C4.mp3: rings for 15.9s, which is 0.5% off six
                // bars at 90bpm. Duration must not be what decides this.
                const result = BarFit.classify({
                    attackSeconds: 0.023,
                    duration: 15.9192,
                    onsetCount: 0,
                    periodicity: 0.03,
                    sustainRatio: 0.03,
                    targetBpm: 90,
                });

                expect(result.label).toBe("one-shot");
                expect(result.strategy).toBe("trim-fade");
                expect(result.bars).toBeNull();
            });

            it("stretches periodic multi-onset material to the grid", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.003,
                    duration: 10.32,
                    onsetCount: 27,
                    periodicity: 0.74,
                    sustainRatio: 0.55,
                    targetBpm: 90,
                });

                expect(result.label).toBe("rhythmic");
                expect(result.strategy).toBe("stretch");
                expect(result.bars).toBe(4);
                expect(result.confidence).toBeGreaterThan(0.6);
            });

            it("stretches a near-miss and is most confident when drift is least", () => {
                const closer = BarFit.classify({
                    attackSeconds: 0.02,
                    duration: 5.8,
                    onsetCount: 2,
                    periodicity: 0.1,
                    sustainRatio: 0.4,
                    targetBpm: 82,
                });
                const further = BarFit.classify({
                    attackSeconds: 0.02,
                    duration: 5.6,
                    onsetCount: 2,
                    periodicity: 0.1,
                    sustainRatio: 0.4,
                    targetBpm: 82,
                });

                expect(closer.label).toBe("near-miss");
                expect(closer.strategy).toBe("stretch");
                expect(closer.confidence).toBeGreaterThan(further.confidence);
            });

            it("flags low confidence when nothing fires decisively", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.01,
                    duration: 7.3,
                    onsetCount: 2,
                    periodicity: 0.2,
                    sustainRatio: 0.35,
                    targetBpm: 90,
                });

                expect(result.confidence).toBeLessThan(0.5);
            });
        });

        describe("a source shorter than a bar", () => {
            /** Padding would leave part of the bar silent. */
            it("is left at its own length rather than padded", () => {
                // 1.55s against a 2.67s bar at 90bpm: 42% short, past any stretch
                const result = BarFit.classify({
                    attackSeconds: 0.2,
                    duration: 1.55,
                    onsetCount: 8,
                    periodicity: 0.7,
                    sustainRatio: 0.4,
                    targetBpm: 90,
                    type: "chop-source",
                });

                expect(result.bars).toBeNull();
                expect(result.strategy).not.toBe("trim-crossfade");
            });

            it("still cuts a source that is too long", () => {
                // 3.5s against a 2.67s bar: 31% long, so there is something to cut
                const result = BarFit.classify({
                    attackSeconds: 0.2,
                    duration: 3.5,
                    onsetCount: 8,
                    periodicity: 0.7,
                    sustainRatio: 0.4,
                    targetBpm: 90,
                    type: "chop-source",
                });

                expect(result.strategy).toBe("trim-crossfade");
                expect(result.bars).toBe(1);
            });
        });

        describe("a tempo stated in the filename", () => {
            /**
             * 4 bars at 170bpm is the same audio counted in half as many bars
             * at 90bpm.
             */
            it("reads a half-time loop as half the bars", () => {
                const result = BarFit.fromTempo({
                    duration: (4 * 4 * 60) / 170,
                    sourceBpm: 170,
                    targetBpm: 90,
                });

                expect(result?.bars).toBe(2);
                expect(result?.targetDuration).toBeCloseTo(5.333, 3);
            });

            it("leaves a loop already near the station tempo alone", () => {
                const result = BarFit.fromTempo({
                    duration: (2 * 4 * 60) / 88,
                    sourceBpm: 88,
                    targetBpm: 90,
                });

                expect(result?.bars).toBe(2);
            });

            it("reads a double-time loop as twice the bars", () => {
                // 2 bars at 45bpm is 10.67s: 4 bars at 90
                const result = BarFit.fromTempo({
                    duration: (2 * 4 * 60) / 45,
                    sourceBpm: 45,
                    targetBpm: 90,
                });

                expect(result?.bars).toBe(4);
            });

            /** A tempo that does not describe whole bars is not this file's. */
            it("refuses a tempo the length does not agree with", () => {
                const result = BarFit.fromTempo({
                    duration: 3.7,
                    sourceBpm: 170,
                    targetBpm: 90,
                });

                expect(result).toBeNull();
            });

            it("does not report a stated bar count as a guess", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.2,
                    duration: (4 * 4 * 60) / 170,
                    onsetCount: 8,
                    periodicity: 0.7,
                    sourceBpm: 170,
                    sustainRatio: 0.4,
                    targetBpm: 90,
                    type: "loop",
                });

                expect(result.bars).toBe(2);
                expect(result.confidence).toBeGreaterThan(0.9);
            });

            it("falls back to searching when the name says nothing", () => {
                const result = BarFit.classify({
                    attackSeconds: 0.2,
                    duration: 5.4,
                    onsetCount: 8,
                    periodicity: 0.7,
                    sourceBpm: null,
                    sustainRatio: 0.4,
                    targetBpm: 90,
                    type: "loop",
                });

                expect(result.bars).toBe(2);
                expect(result.confidence).toBeLessThan(0.9);
            });
        });
    });

    describe("classification with measured signals", () => {
        const SAMPLE_RATE = 44100;

        function classify(samples: Float32Array, bpm: number) {
            const duration = samples.length / SAMPLE_RATE;
            const onsets = Onsets.analyze(samples, SAMPLE_RATE);
            const envelope = Envelope.describe(samples, SAMPLE_RATE);

            return BarFit.classify({
                attackSeconds: envelope.attackSeconds,
                duration,
                onsetCount: onsets.onsets.length,
                periodicity: onsets.periodicity,
                sustainRatio: envelope.sustainRatio,
                targetBpm: bpm,
            });
        }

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

        function silence(seconds: number): Float32Array {
            return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
        }

        it("calls a drum-like loop rhythmic and fits it to bars", () => {
            // 8 hits over 2.6667s = one bar at 90bpm
            const samples = beatAt(90, 1, 8);

            const result = classify(samples, 90);

            expect(result.strategy).toBe("stretch");
            expect(result.bars).toBe(1);
        });

        it("calls a single decaying hit a one-shot however long it rings", () => {
            // One attack, six seconds of tail: almost exactly two bars at
            // 90bpm.
            const samples = decay(6, 3);

            const result = classify(samples, 90);

            expect(result.label).toBe("one-shot");
            expect(result.bars).toBeNull();
        });

        it("calls a slow sustained pad a texture", () => {
            const samples = pad(10.6);

            const result = classify(samples, 90);

            expect(result.label).toBe("texture");
        });
    });
});
