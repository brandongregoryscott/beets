import { describe, expect, it } from "vitest";
import { Values } from "../src/values.js";

describe("Values", () => {
    it.each([
        ["isCount", [0, 3], [-1, 1.5, "1", Infinity]],
        ["isFinite", [-1, 0], [NaN, Infinity, "0"]],
        ["isPositive", [0.1], [0, -1, Infinity]],
        ["isRecord", [{}], [null, [], "{}"]],
        ["isText", ["a"], ["", "  ", 1, null]],
        ["isUnit", [0, 1], [-0.1, 1.1]],
    ] as const)("checks %s", (name, accepted, rejected) => {
        const check: (value: unknown) => boolean = Values[name];

        expect(accepted.every((value) => check(value))).toBe(true);
        expect(rejected.some((value) => check(value))).toBe(false);
    });

    it("matches options exactly, without converting arrays to strings", () => {
        const options = { Loop: "loop" } as const;

        expect(Values.isOneOf(options, "loop")).toBe(true);
        expect(Values.isOneOf(options, ["loop"])).toBe(false);
    });
});
