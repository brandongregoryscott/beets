import { describe, expect, it } from "vitest";
import { weightedIndex } from "./weighted-index.ts";

describe("weightedIndex", () => {
    it.each([
        [0, 0],
        [0.749999, 0],
        [0.75, 1],
        [0.999999, 1],
    ])("selects the interval containing draw %s", (draw, expected) => {
        expect(weightedIndex([3, 1], draw)).toBe(expected);
    });

    it("skips zero-weight entries, including at the start of an interval", () => {
        expect(weightedIndex([0, 2, 0, 2], 0)).toBe(1);
        expect(weightedIndex([0, 2, 0, 2], 0.5)).toBe(3);
    });

    it("leaves empty and zero-weight fallbacks to the caller", () => {
        expect(weightedIndex([], 0.5)).toBeUndefined();
        expect(weightedIndex([0, 0], 0.5)).toBeUndefined();
    });
});
