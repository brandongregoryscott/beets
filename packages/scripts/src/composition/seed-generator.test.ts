import type { PreparedSample } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { KeyCompatibility } from "./key-compatibility.ts";
import { MusicTheory } from "./music-theory.ts";
import { SeedGenerator } from "./seed-generator.ts";

const LIBRARY: Record<string, PreparedSample> = {
    "test/dmin": loop("test/dmin", "D", "minor"),
    "test/fmaj": loop("test/fmaj", "F", "major"),
    "test/other-group": {
        ...loop("test/other-group", "B", "major"),
        group: "guitar",
    },
};

describe("SeedGenerator", () => {
    describe("propose", () => {
        it("proposes the number asked for", () => {
            expect(propose(5)).toHaveLength(5);
        });

        it("proposes the same candidates every time", () => {
            expect(propose(6)).toEqual(propose(6));
        });

        it("gives every candidate its own id", () => {
            const ids = propose(50).map((seed) => seed.id);

            expect(new Set(ids).size).toBe(ids.length);
        });

        it("names the station in the id", () => {
            expect(propose(1)[0].id.startsWith("test-")).toBe(true);
        });

        it("pages without repeating itself", () => {
            const first = propose(10).map((seed) => seed.id);
            const second = SeedGenerator.propose({
                count: 10,
                library: LIBRARY,
                offset: 10,
                station: station(),
            }).map((seed) => seed.id);

            expect(first.some((id) => second.includes(id))).toBe(false);
        });

        it("draws energy and valence inside the declared ranges", () => {
            propose(40).forEach((seed) => {
                expect(seed.energy).toBeGreaterThanOrEqual(0.3);
                expect(seed.energy).toBeLessThanOrEqual(0.9);
                expect(seed.valence).toBeGreaterThanOrEqual(0.2);
                expect(seed.valence).toBeLessThanOrEqual(0.8);
            });
        });

        it("keeps bpm inside the station's repitch tolerance", () => {
            propose(40).forEach((seed) => {
                expect(seed.bpm).toBeGreaterThanOrEqual(86);
                expect(seed.bpm).toBeLessThanOrEqual(94);
            });
        });

        it("draws only progressions the station declared", () => {
            const declared = ["1-6-4-5", "2-5-1-1"];

            propose(40).forEach((seed) => {
                expect(declared).toContain(seed.chords.join("-"));
            });
        });

        /**
         * Both loops, D minor and F major, share F as a parent, so they cover
         * every mode of F.
         */
        it("only proposes keys the station's loops can serve", () => {
            propose(60).forEach((seed) => {
                const context = MusicTheory.resolve(seed);

                expect(
                    KeyCompatibility.parentMajor({
                        key: context.tonic,
                        mode: context.mode,
                    })
                ).toBe(5);
            });
        });

        /**
         * Drawing tonalities uniformly would make locrian as common as minor.
         */
        it("weights modes rather than treating them as equals", () => {
            const modes = propose(200).map(
                (seed) => MusicTheory.resolve(seed).mode
            );

            const count = (mode: string) =>
                modes.filter((name) => name === mode).length;

            expect(count("minor")).toBeGreaterThan(count("phrygian"));
            expect(count("locrian")).toBe(0);
        });

        it("honours the weights a station declares", () => {
            const seeds = SeedGenerator.propose({
                count: 60,
                library: LIBRARY,
                station: station({ modes: { dorian: 1 } }),
            });

            seeds.forEach((seed) => {
                expect(MusicTheory.resolve(seed).mode).toBe("dorian");
            });
        });

        it("reaches modes no loop is labelled with", () => {
            const modes = new Set(
                propose(60).map((seed) => MusicTheory.resolve(seed).mode)
            );

            expect(modes.size).toBeGreaterThan(2);
        });

        it("ignores loops outside the layer's group", () => {
            // The guitar group holds B major, whose parent is B
            propose(60).forEach((seed) => {
                const context = MusicTheory.resolve(seed);

                expect(
                    KeyCompatibility.parentMajor({
                        key: context.tonic,
                        mode: context.mode,
                    })
                ).not.toBe(11);
            });
        });

        it("honours an explicit key list over the library", () => {
            const seeds = SeedGenerator.propose({
                count: 20,
                library: LIBRARY,
                station: station({
                    keys: ["A minor"],
                }),
            });

            seeds.forEach((seed) => {
                const context = MusicTheory.resolve(seed);

                expect(`${context.tonic} ${context.mode}`).toBe("A minor");
            });
        });

        /** A station with no prepped loops still has to be workable. */
        it("falls back to every key when nothing can be served", () => {
            const seeds = SeedGenerator.propose({
                count: 10,
                library: {},
                station: station(),
            });

            expect(seeds).toHaveLength(10);
            expect(new Set(seeds.map((seed) => seed.key)).size).toBeGreaterThan(
                1
            );
        });

        it("gives two stations different candidates", () => {
            const other = SeedGenerator.propose({
                count: 5,
                library: LIBRARY,
                station: { ...station(), id: "other" },
            });

            expect(other.map((seed) => seed.id)).not.toEqual(
                propose(5).map((seed) => seed.id)
            );
        });
    });

    describe("tonalities", () => {
        it("covers every key and mode a seed can name", () => {
            expect(SeedGenerator.tonalities()).toHaveLength(84);
        });

        it("reports what the pipeline resolves them to, not the raw mode", () => {
            const ionian = SeedGenerator.tonalities().filter(
                (tonality) => tonality.modeNum === 1
            );

            expect(ionian.every((tonality) => tonality.mode === "major")).toBe(
                true
            );
        });
    });
});

function loop(id: string, key: string, mode: string): PreparedSample {
    return PreparedSampleFactory.build({
        bars: 2,
        file: `${id}.mp3`,
        group: "rhodes",
        id,
        key,
        mode,
        type: "loop",
    });
}

function propose(count: number) {
    return SeedGenerator.propose({
        count,
        library: LIBRARY,
        station: station(),
    });
}

function station(seeds: Partial<StationConfig["seeds"]> = {}): StationConfig {
    return {
        arrangement: { intro: 1, measures: { max: 48, min: 32 }, outro: 3 },
        bpm: 90,
        fadeOutDuration: 8,
        id: "test",
        layers: { loops: { group: "rhodes" } },
        name: "Test",
        repitchTolerance: 0.04,
        seeds: {
            energy: { max: 0.9, min: 0.3 },
            progressions: [
                { degrees: [1, 6, 4, 5], weight: 2 },
                { degrees: [2, 5, 1, 1] },
            ],
            valence: { max: 0.8, min: 0.2 },
            ...seeds,
        },
    };
}
