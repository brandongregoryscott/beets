import { describe, expect, it } from "vitest";
import { Signals } from "../test/signals.ts";
import { Onsets } from "./onsets.ts";

describe("Onsets", () => {
    describe("onset detection", () => {
        describe("analyze", () => {
            it("finds the pulse of a click train and reports its tempo", () => {
                // clicks every 0.5s = 120 bpm
                const samples = Signals.beatAt(120, 2, 4);

                const result = Onsets.analyze(samples, Signals.sampleRate);

                expect(result.onsets.length).toBeGreaterThanOrEqual(6);
                expect(result.periodicity).toBeGreaterThan(0.4);
                expect(result.tempo).toBeCloseTo(120, 0);
            });

            it("reports no meaningful pulse for a steady tone", () => {
                const samples = Signals.tone(3, 220);

                const result = Onsets.analyze(samples, Signals.sampleRate);

                expect(result.onsets.length).toBeLessThan(4);
            });

            it("returns nothing for silence", () => {
                const samples = Signals.silence(1);

                const result = Onsets.analyze(samples, Signals.sampleRate);

                expect(result.onsets).toEqual([]);
                expect(result.periodicity).toBe(0);
                expect(result.tempo).toBeNull();
            });
        });
    });

    describe("synthetic rhythmic signals", () => {
        it("finds the tempo of a click train within an octave error", () => {
            const samples = Signals.beatAt(120, 2, 8);

            const result = Onsets.analyze(samples, Signals.sampleRate);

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
            const result = Onsets.analyze(
                Signals.chord(5, [220, 277.18]),
                Signals.sampleRate
            );

            expect(result.onsets.length).toBeGreaterThan(50);
        });

        it("keeps a rhythmic loop's onsets well above a pad's", () => {
            const rhythmic = Onsets.analyze(
                Signals.beatAt(90, 2, 8),
                Signals.sampleRate
            );
            const sustained = Onsets.analyze(
                Signals.pad(5),
                Signals.sampleRate
            );

            expect(rhythmic.onsets.length).toBeGreaterThan(
                sustained.onsets.length + 4
            );
        });
    });
});
