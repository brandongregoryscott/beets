import { sortBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import { SeededRandom } from "./seeded-random.ts";

function draw(seed: number, count = 8): number[] {
    const random = new SeededRandom(seed);

    return Array.from({ length: count }, () => random.next());
}

describe("SeededRandom", () => {
    describe("next", () => {
        it("repeats exactly for the same seed", () => {
            expect(draw(42)).toEqual(draw(42));
        });

        it("stays inside [0, 1)", () => {
            const values = draw(7, 500);

            expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
            expect(Math.max(...values)).toBeLessThan(1);
        });

        it("does not repeat itself within a run", () => {
            const values = draw(3, 200);

            expect(new Set(values).size).toBe(values.length);
        });

        /** Integer seeds that share their low 8 bits must still differ. */
        it("gives large integer seeds their own streams", () => {
            const streams = new Set(
                Array.from({ length: 2000 }, (_unused, index) =>
                    draw(3_000_000_000 + index, 4).join(",")
                )
            );

            expect(streams.size).toBe(2000);
        });

        it("separates seeds that differ by a multiple of 256", () => {
            expect(draw(1000)).not.toEqual(draw(1256));
        });

        it("still separates fractional seeds", () => {
            const streams = new Set(
                Array.from({ length: 400 }, (_unused, index) =>
                    draw(1.192 + index * 0.001, 4).join(",")
                )
            );

            expect(streams.size).toBe(400);
        });

        it("separates seeds a salt apart", () => {
            expect(draw(1.192 + 13)).not.toEqual(draw(1.192 + 29));
        });
    });

    describe("nextInt", () => {
        it("covers the whole inclusive range", () => {
            const random = new SeededRandom(11);
            const seen = new Set(
                Array.from({ length: 400 }, () => random.nextInt(0, 3))
            );

            expect(sortBy([...seen])).toEqual([0, 1, 2, 3]);
        });
    });

    describe("pick", () => {
        it("returns undefined for an empty list", () => {
            expect(new SeededRandom(1).pick([])).toBeUndefined();
        });

        it("picks every item eventually", () => {
            const random = new SeededRandom(5);
            const items = ["a", "b", "c"];
            const seen = new Set(
                Array.from({ length: 200 }, () => random.pick(items))
            );

            expect(seen.size).toBe(items.length);
        });
    });

    describe("weightedIndex", () => {
        it.each([
            [0, 0],
            [0.749999, 0],
            [0.75, 1],
            [0.999999, 1],
        ])("selects the interval containing draw %s", (draw, expected) => {
            expect(SeededRandom.weightedIndex([3, 1], draw)).toBe(expected);
        });

        it("skips zero-weight entries, including at the start of an interval", () => {
            expect(SeededRandom.weightedIndex([0, 2, 0, 2], 0)).toBe(1);
            expect(SeededRandom.weightedIndex([0, 2, 0, 2], 0.5)).toBe(3);
        });

        it("leaves empty and zero-weight fallbacks to the caller", () => {
            expect(SeededRandom.weightedIndex([], 0.5)).toBeUndefined();
            expect(SeededRandom.weightedIndex([0, 0], 0.5)).toBeUndefined();
        });
    });
});
