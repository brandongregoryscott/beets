import { describe, expect, it } from "vitest";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { CoreUtils } from "../utilities/core-utils.ts";
import { MusicTheory } from "./music-theory.ts";

describe("MusicTheory", () => {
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

            expect(context.seed).toBe(CoreUtils.hashString("boombap-0f3a91"));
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
