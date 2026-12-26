import { describe, expect, it } from "vitest";
import { Values } from "../src/values.js";

describe("Values", () => {
    it.each([
        ["count", [0, 3], [-1, 1.5, "1", Infinity]],
        ["finite", [-1, 0], [NaN, Infinity, "0"]],
        ["positive", [0.1], [0, -1, Infinity]],
        ["record", [{}], [null, [], "{}"]],
        ["text", ["a"], ["", "  ", 1, null]],
        ["unit", [0, 1], [-0.1, 1.1]],
    ] as const)("checks %s", (name, accepted, rejected) => {
        const check: (value: unknown) => boolean = Values[name];

        expect(accepted.every((value) => check(value))).toBe(true);
        expect(rejected.some((value) => check(value))).toBe(false);
    });

    it("matches options exactly, without converting arrays to strings", () => {
        const options = { Loop: "loop" } as const;

        expect(Values.oneOf(options, "loop")).toBe(true);
        expect(Values.oneOf(options, ["loop"])).toBe(false);
    });
});
