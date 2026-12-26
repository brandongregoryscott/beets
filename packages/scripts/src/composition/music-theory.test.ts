import { describe, expect, it } from "vitest";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { MusicTheory } from "./music-theory.ts";

describe("MusicTheory", () => {
    describe("parentMajor", () => {
        it("leaves a major key where it is", () => {
            expect(MusicTheory.parentMajor({ key: "C", mode: "major" })).toBe(
                0
            );
        });

        /** A minor and C major are the same seven notes. */
        it("reduces a minor key to its relative major", () => {
            expect(MusicTheory.parentMajor({ key: "A", mode: "minor" })).toBe(
                0
            );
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
                expect(MusicTheory.parentMajor(tonality)).toBe(0);
            });
        });

        it("has no opinion when the key is unknown", () => {
            expect(
                MusicTheory.parentMajor({ key: null, mode: "major" })
            ).toBeNull();
        });

        it("has no opinion about a mode it does not know", () => {
            expect(
                MusicTheory.parentMajor({ key: "C", mode: "klingon" })
            ).toBeNull();
        });
    });

    describe("isCompatible", () => {
        it("accepts the same key and mode", () => {
            expect(
                MusicTheory.isCompatible(
                    { key: "F", mode: "major" },
                    { key: "F", mode: "major" }
                )
            ).toBe(true);
        });

        it("accepts a relative minor over a major track", () => {
            expect(
                MusicTheory.isCompatible(
                    { key: "A", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(true);
        });

        it("accepts a major sample over a modal track", () => {
            expect(
                MusicTheory.isCompatible(
                    { key: "C", mode: "major" },
                    { key: "D", mode: "dorian" }
                )
            ).toBe(true);
        });

        it("rejects an unrelated key", () => {
            expect(
                MusicTheory.isCompatible(
                    { key: "F", mode: "major" },
                    { key: "C", mode: "major" }
                )
            ).toBe(false);
        });

        it("rejects material with no key", () => {
            expect(
                MusicTheory.isCompatible(
                    { key: null, mode: null },
                    { key: "C", mode: "major" }
                )
            ).toBe(false);
        });
    });

    describe("shiftFor", () => {
        it("is zero for material already in key", () => {
            expect(
                MusicTheory.shiftFor(
                    { key: "A", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(0);
        });

        it("takes the shorter way round", () => {
            // E major to C major is down four, not up eight
            expect(
                MusicTheory.shiftFor(
                    { key: "E", mode: "major" },
                    { key: "C", mode: "major" }
                )
            ).toBe(-4);
        });

        it("never moves further than a tritone", () => {
            const keys = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab"];

            keys.forEach((key) => {
                const shift = MusicTheory.shiftFor(
                    { key, mode: "major" },
                    { key: "C", mode: "major" }
                );

                expect(Math.abs(shift ?? 0)).toBeLessThanOrEqual(6);
            });
        });

        it("moves a minor sample into a major track's scale", () => {
            // D minor's parent is F; to sit in C, move down five
            expect(
                MusicTheory.shiftFor(
                    { key: "D", mode: "minor" },
                    { key: "C", mode: "major" }
                )
            ).toBe(-5);
        });

        it("has no opinion about material with no key", () => {
            expect(
                MusicTheory.shiftFor(
                    { key: null, mode: null },
                    { key: "C", mode: "major" }
                )
            ).toBeNull();
        });
    });

    describe("resolve", () => {
        it("resolves C major correctly", () => {
            const seed = TrackSeedFactory.build({ key: 1, mode: 1 });

            const context = MusicTheory.resolve(seed);

            expect(context.tonic).toBe("C");
            expect(context.mode).toBe("major");
            expect(context.notesInScale).toContain("C");
            expect(context.notesInScale).toContain("E");
            expect(context.notesInScale).toContain("G");
        });

        it("resolves A minor correctly", () => {
            const seed = TrackSeedFactory.build({ key: 10, mode: 6 });

            const context = MusicTheory.resolve(seed);

            expect(context.tonic).toBe("A");
            expect(context.mode).toBe("minor");
        });

        it("simplifies enharmonic keys", () => {
            // C# major should simplify to Db major
            const seed = TrackSeedFactory.build({ key: 2, mode: 1 });

            // C# major has 7 sharps, Db major has 5 flats — Db should win
            const context = MusicTheory.resolve(seed);

            expect(context.tonic).toBe("Db");
            expect(context.mode).toBe("major");
        });

        it("uses G# minor's five sharps instead of Ab minor's seven flats", () => {
            const context = MusicTheory.resolve(
                TrackSeedFactory.build({ key: 9, mode: 6 })
            );

            expect(context.tonic).toBe("G#");
            expect(context.mode).toBe("minor");
            expect(context.notesInScale).toEqual([
                "G#",
                "A#",
                "B",
                "C#",
                "D#",
                "E",
                "F#",
            ]);
        });

        it("retains the original minor spelling when signatures are equally simple", () => {
            const context = MusicTheory.resolve(
                TrackSeedFactory.build({ key: 4, mode: 6 })
            );

            expect(context.tonic).toBe("Eb");
        });

        it("derives one seed number from the track id", () => {
            const context = MusicTheory.resolve(
                TrackSeedFactory.build({ id: "boombap-0f3a91" })
            );

            expect(context.seed).toBe(
                SeededRandom.hashString("boombap-0f3a91")
            );
        });

        it("gives two tracks different seeds however alike they are", () => {
            // Tracks may share energy and valence, so the seed must not derive
            // from them.
            const shared = { energy: 0.5, valence: 0.5 };
            const first = MusicTheory.resolve(
                TrackSeedFactory.build({ ...shared, id: "a" })
            );
            const second = MusicTheory.resolve(
                TrackSeedFactory.build({ ...shared, id: "b" })
            );

            expect(first.seed).not.toBe(second.seed);
        });
    });
});
