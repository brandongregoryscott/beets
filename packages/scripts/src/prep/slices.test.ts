import { describe, expect, it } from "vitest";
import { Slices } from "./slices.ts";

describe("Slices", () => {
    describe("scaleFor", () => {
        it("scales onsets when the audio was stretched", () => {
            const result = Slices.scaleFor({
                duration: 2,
                strategy: "stretch",
                targetDuration: 2.666667,
            });

            expect(result).toBeCloseTo(1.333, 3);
        });

        /**
         * A padded source's onsets must not be scaled past the end of the
         * audio.
         */
        it("leaves onsets alone when the audio was only padded or trimmed", () => {
            const result = Slices.scaleFor({
                duration: 1.55,
                strategy: "trim-crossfade",
                targetDuration: 2.666667,
            });

            expect(result).toBe(1);
        });

        it("leaves onsets alone when nothing was fitted", () => {
            expect(
                Slices.scaleFor({
                    duration: 1.55,
                    strategy: "trim-fade",
                    targetDuration: null,
                })
            ).toBe(1);
        });
    });

    describe("audibleSeconds", () => {
        it("stops at the source's end when the render was padded", () => {
            const result = Slices.audibleSeconds({
                duration: 1.55,
                rendered: 2.666667,
                scale: 1,
                tailSeconds: 0,
            });

            expect(result).toBe(1.55);
        });

        it("is the whole render when the audio was stretched to fit", () => {
            const result = Slices.audibleSeconds({
                duration: 2,
                rendered: 2.666667,
                scale: 1.333334,
                tailSeconds: 0,
            });

            expect(result).toBeCloseTo(2.666667, 4);
        });

        it("discounts a decaying tail, in rendered time", () => {
            const result = Slices.audibleSeconds({
                duration: 2,
                rendered: 4,
                scale: 2,
                tailSeconds: 0.5,
            });

            expect(result).toBe(3);
        });

        it("never goes negative", () => {
            const result = Slices.audibleSeconds({
                duration: 1,
                rendered: 1,
                scale: 1,
                tailSeconds: 5,
            });

            expect(result).toBe(0);
        });
    });

    describe("snap", () => {
        const options = {
            audibleSeconds: 2.666667,
            bpm: 90,
            onsets: [],
            scale: 1,
        };

        it("always starts at zero", () => {
            expect(Slices.snap(options)).toEqual([0]);
        });

        it("moves an onset to the nearest sixteenth", () => {
            // A sixteenth at 90bpm is 0.166667s
            const result = Slices.snap({ ...options, onsets: [0.51, 0.66] });

            expect(result).toEqual([0, 0.5, 0.666667]);
        });

        it("drops onsets past the audible end", () => {
            const result = Slices.snap({
                ...options,
                audibleSeconds: 1,
                onsets: [0.5, 1.5, 2],
            });

            expect(result).toEqual([0, 0.5]);
        });

        it("scales onsets into rendered time first", () => {
            const result = Slices.snap({
                ...options,
                onsets: [1],
                scale: 2,
            });

            expect(result).toEqual([0, 2]);
        });

        it("collapses onsets that snap to the same sixteenth", () => {
            const result = Slices.snap({
                ...options,
                onsets: [0.5, 0.52, 0.49],
            });

            expect(result).toEqual([0, 0.5]);
        });

        it("keeps them in order", () => {
            const result = Slices.snap({
                ...options,
                onsets: [2, 0.5, 1],
            });

            expect(result).toEqual([0, 0.5, 1, 2]);
        });
    });
});
