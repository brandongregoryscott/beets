import { sortBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import { KeyCompatibility } from "./key-compatibility.ts";

describe("KeyCompatibility", () => {
    describe("parentMajor", () => {
        it("leaves a major key where it is", () => {
            expect(
                KeyCompatibility.parentMajor({ key: "C", mode: "major" })
            ).toBe(0);
        });

        /** A minor and C major are the same seven notes. */
        it("reduces a minor key to its relative major", () => {
            expect(
                KeyCompatibility.parentMajor({ key: "A", mode: "minor" })
            ).toBe(0);
        });

        it("reduces every mode of C to C", () => {
            const modes = [
                { key: "C", mode: "major" },
                { key: "D", mode: "dorian" },
                { key: "E", mode: "phrygian" },
                { key: "F", mode: "lydian" },
                { key: "G", mode: "mixolydian" },
                { key: "A", mode: "minor" },
                { key: "B", mode: "locrian" },
            ];

            modes.forEach((tonality) => {
                expect(KeyCompatibility.parentMajor(tonality)).toBe(0);
            });
        });

        it("has no opinion when the key is unknown", () => {
            expect(
                KeyCompatibility.parentMajor({ key: null, mode: "major" })
            ).toBeNull();
        });

        it("has no opinion about a mode it does not know", () => {
            expect(
                KeyCompatibility.parentMajor({ key: "C", mode: "klingon" })
            ).toBeNull();
        });
    });

    describe("matches", () => {
        it("accepts the same key and mode", () => {
            expect(
                KeyCompatibility.matches(
                    { key: "F", mode: "major" },
                    { key: "F", mode: "major" }
                )
            ).toBe(true);
        });

        it("accepts a relative minor over a major track", () => {
            expect(
                KeyCompatibility.matches(
                    { key: "A", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(true);
        });

        it("accepts a major sample over a modal track", () => {
            expect(
                KeyCompatibility.matches(
                    { key: "C", mode: "major" },
                    { key: "D", mode: "dorian" }
                )
            ).toBe(true);
        });

        it("rejects an unrelated key", () => {
            expect(
                KeyCompatibility.matches(
                    { key: "F", mode: "major" },
                    { key: "C", mode: "major" }
                )
            ).toBe(false);
        });

        it("rejects material with no key", () => {
            expect(
                KeyCompatibility.matches(
                    { key: null, mode: null },
                    { key: "C", mode: "major" }
                )
            ).toBe(false);
        });
    });

    describe("shiftFor", () => {
        it("is zero for material already in key", () => {
            expect(
                KeyCompatibility.shiftFor(
                    { key: "A", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(0);
        });

        it("takes the shorter way round", () => {
            // E major to C major is down four, not up eight
            expect(
                KeyCompatibility.shiftFor(
                    { key: "E", mode: "major" },
                    { key: "C", mode: "major" }
                )
            ).toBe(-4);
        });

        it("never moves further than a tritone", () => {
            const keys = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab"];

            keys.forEach((key) => {
                const shift = KeyCompatibility.shiftFor(
                    { key, mode: "major" },
                    { key: "C", mode: "major" }
                );

                expect(Math.abs(shift ?? 0)).toBeLessThanOrEqual(6);
            });
        });

        it("moves a minor sample into a major track's scale", () => {
            // D minor's parent is F; to sit in C, move down five
            expect(
                KeyCompatibility.shiftFor(
                    { key: "D", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(-5);
        });

        it("has no opinion about material with no key", () => {
            expect(
                KeyCompatibility.shiftFor(
                    { key: null, mode: null },
                    { key: "C", mode: "major" }
                )
            ).toBeNull();
        });
    });

    describe("relatives", () => {
        it("lists the modes that share a track's notes", () => {
            const result = sortBy(
                KeyCompatibility.relatives({
                    key: "C",
                    mode: "major",
                }).map(
                    (tonality) =>
                        `${String(tonality.key)} ${String(tonality.mode)}`
                )
            );

            expect(result).toEqual([
                "A minor",
                "B locrian",
                "C major",
                "D dorian",
                "E phrygian",
                "F lydian",
                "G mixolydian",
            ]);
        });

        it("is empty for a tonality it cannot place", () => {
            expect(
                KeyCompatibility.relatives({ key: null, mode: null })
            ).toEqual([]);
        });
    });
});
