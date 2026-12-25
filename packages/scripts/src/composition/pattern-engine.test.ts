import { describe, expect, it } from "vitest";
import { PatternEngine } from "./pattern-engine.ts";

describe("PatternEngine", () => {
    describe("expand", () => {
        it("places four hits on the beats of a bar", () => {
            const result = PatternEngine.expand({
                pattern: "x---x---x---x---",
            });

            expect(result.map((hit) => hit.tick)).toEqual([0, 128, 256, 384]);
        });

        it("ignores rests", () => {
            const result = PatternEngine.expand({
                pattern: "x--x--x---x-----",
            });

            expect(result).toHaveLength(4);
            expect(result.map((hit) => hit.tick)).toEqual([0, 96, 192, 320]);
        });

        it("lengthens a sustained hit rather than retriggering it", () => {
            const result = PatternEngine.expand({
                pattern: "x_______x-------",
            });

            expect(result).toHaveLength(2);
            expect(result[0].lengthTicks).toBe(256);
            expect(result[1].tick).toBe(256);
        });

        it("places subdivided steps between grid positions", () => {
            const result = PatternEngine.expand({ pattern: "x-[xx]-" });

            expect(result.map((hit) => hit.tick)).toEqual([0, 64, 80]);
        });

        it("treats a step as a quarter note when asked", () => {
            const result = PatternEngine.expand({
                pattern: "x-x-",
                subdiv: "4n",
            });

            expect(result.map((hit) => hit.tick)).toEqual([0, 256]);
        });

        it("retains the original default velocity", () => {
            const result = PatternEngine.expand({ pattern: "x" });

            expect(result[0].velocity).toBeCloseTo(100 / 127, 6);
        });

        it("retains integer-tick rounding for odd and nested subdivisions", () => {
            const result = PatternEngine.expand({ pattern: "[xxx]" });

            expect(result.map((hit) => [hit.tick, hit.lengthTicks])).toEqual([
                [0, 11],
                [11, 11],
                [22, 10],
            ]);
            expect(PatternEngine.lengthInBars({ pattern: "[xxx]" })).toBe(
                1 / 16
            );
            expect(
                PatternEngine.expand({ pattern: "x-[x[xx]]-" }).map(
                    (hit) => hit.tick
                )
            ).toEqual([0, 64, 80, 88]);
        });

        it("extends a rest without turning it into a hit", () => {
            const result = PatternEngine.expand({ pattern: "x-_x" });

            expect(result.map((hit) => hit.tick)).toEqual([0, 96]);
        });
    });

    describe("lengthInBars", () => {
        it("counts sixteen sixteenths as one bar", () => {
            const result = PatternEngine.lengthInBars({
                pattern: "x---x---x---x---",
            });

            expect(result).toBe(1);
        });

        it("counts a two-bar pattern as two", () => {
            const result = PatternEngine.lengthInBars({
                pattern: "x".repeat(32),
            });

            expect(result).toBe(2);
        });
    });

    describe("tickToTransportTime", () => {
        it("maps the start of the pattern to the start of a bar", () => {
            const result = PatternEngine.tickToTransportTime(0);

            expect(result).toBe("0:0:0");
        });

        it("maps a quarter note to the second beat", () => {
            const result = PatternEngine.tickToTransportTime(128);

            expect(result).toBe("0:1:0");
        });

        it("maps a sixteenth to a sixteenth", () => {
            const result = PatternEngine.tickToTransportTime(32);

            expect(result).toBe("0:0:1");
        });

        it("rolls over into the next bar", () => {
            const result = PatternEngine.tickToTransportTime(512);

            expect(result).toBe("1:0:0");
        });

        it("offsets by whole bars", () => {
            // 160 ticks is 1.25 quarters: beat 1 plus one sixteenth
            const result = PatternEngine.tickToTransportTime(160, 4);

            expect(result).toBe("4:1:1");
        });

        it("adds the bar offset on top of a rollover", () => {
            const result = PatternEngine.tickToTransportTime(512 + 128, 4);

            expect(result).toBe("5:1:0");
        });

        it("keeps a subdivided hit on a fractional sixteenth", () => {
            const result = PatternEngine.tickToTransportTime(80);

            expect(result).toBe("0:0:2.5");
        });
    });

    describe("toTriggers", () => {
        it("builds one trigger per hit against the given sample", () => {
            const result = PatternEngine.toTriggers({
                pattern: "x---x---",
                sampleId: "boombap/kick-01",
            });

            expect(result).toHaveLength(2);
            expect(result[0].sampleId).toBe("boombap/kick-01");
            expect(result.map((trigger) => trigger.time)).toEqual([
                "0:0:0",
                "0:1:0",
            ]);
        });

        it("carries slice offset, duration and transpose through", () => {
            const result = PatternEngine.toTriggers({
                duration: 0.25,
                offset: 1.5,
                pattern: "x",
                sampleId: "boombap/break-01",
                transpose: 2,
            });

            expect(result[0].duration).toBe(0.25);
            expect(result[0].offset).toBe(1.5);
            expect(result[0].transpose).toBe(2);
        });

        it("scales velocity by the lane volume", () => {
            const result = PatternEngine.toTriggers({
                pattern: "x",
                sampleId: "boombap/kick-01",
                volume: 0.5,
            });

            expect(result[0].velocity).toBeCloseTo(100 / 127 / 2, 6);
        });

        it("starts the pattern on the requested bar", () => {
            const result = PatternEngine.toTriggers({
                barOffset: 2,
                pattern: "x---x---",
                sampleId: "boombap/kick-01",
            });

            expect(result.map((trigger) => trigger.time)).toEqual([
                "2:0:0",
                "2:1:0",
            ]);
        });
    });

    describe("validate", () => {
        it("rejects R, which would make expansion nondeterministic", () => {
            expect(() =>
                PatternEngine.expand({ pattern: "x-R-" })
            ).toThrowError(/Math\.random/);
        });

        it("rejects characters outside the notation", () => {
            expect(() =>
                PatternEngine.expand({ pattern: "x-?-" })
            ).toThrowError(/outside/);
        });

        it("accepts the full notation", () => {
            expect(() =>
                PatternEngine.expand({ pattern: "x-_[xx]" })
            ).not.toThrow();
        });

        it.each(["[xx", "x]", "[]", "x[[]]"])(
            "rejects malformed subdivisions: %s",
            (pattern) => {
                expect(() => PatternEngine.expand({ pattern })).toThrow(
                    /subdivision/i
                );
            }
        );

        it("explains a subdivision that cannot advance musical time", () => {
            expect(() => PatternEngine.expand({ pattern: "[___]" })).toThrow(
                "Subdivision must contain a hit or rest"
            );
        });
    });

    describe("determinism", () => {
        it("expands the same pattern identically every time", () => {
            const first = PatternEngine.toTriggers({
                pattern: "x-[xx]-x_--x----",
                sampleId: "boombap/kick-01",
            });
            const second = PatternEngine.toTriggers({
                pattern: "x-[xx]-x_--x----",
                sampleId: "boombap/kick-01",
            });

            expect(first).toEqual(second);
        });
    });
});
