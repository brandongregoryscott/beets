import { describe, expect, it } from "vitest";
import { secondsFor } from "./compile-track.js";

describe("secondsFor", () => {
    it("bakes 16th swing while leaving downbeats and eighths fixed", () => {
        expect(secondsFor("1:0:0", 60, 0.5)).toBe(4);
        expect(secondsFor("0:0:1", 60, 0.5)).toBeCloseTo(0.25 + 0.5 / 6);
        expect(secondsFor("0:0:2", 60, 0.5)).toBe(0.5);
    });

    it.each(["4n", "bad", {}, undefined])(
        "rejects unsupported generated timing: %s",
        (time) => {
            expect(() => secondsFor(time, 90)).toThrow(
                "Unsupported generated time"
            );
        }
    );
});
