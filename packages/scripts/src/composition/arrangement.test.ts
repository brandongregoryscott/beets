import { sumBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import type {
    StationArrangement,
    StationConfig,
    StationSections,
} from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { Arrangement } from "./arrangement.ts";
import { MusicTheory } from "./music-theory.ts";

const ARRANGEMENT: StationArrangement = {
    intro: 1,
    measures: { max: 16, min: 8 },
    outro: 3,
};

const SECTIONS: StationSections = {
    arc: ["intro", "groove", "full", "break", "full", "outro"],
    bars: 8,
    kinds: {
        break: { layers: ["chops"] },
        full: { layers: ["bass", "chops", "drums", "loops"] },
        groove: { layers: ["bass", "drums"] },
        intro: { layers: ["drums"] },
        outro: { layers: ["drums", "loops"] },
    },
};

describe("Arrangement", () => {
    describe("buildSections", () => {
        it("covers the whole track", () => {
            const plan = Arrangement.buildSections({
                mainLength: 48,
                sections: SECTIONS,
            });
            const covered = sumBy(plan, (section) => section.bars);

            expect(covered).toBe(48);
        });

        it("starts each section where the last one ended", () => {
            const plan = Arrangement.buildSections({
                mainLength: 48,
                sections: SECTIONS,
            });

            plan.forEach((section, index) => {
                const previous = plan[index - 1];
                const expected =
                    previous == null
                        ? 0
                        : previous.startMeasure + previous.bars;

                expect(section.startMeasure).toBe(expected);
            });
        });

        it("shortens the last section rather than overrunning", () => {
            const plan = Arrangement.buildSections({
                mainLength: 44,
                sections: SECTIONS,
            });

            expect(plan[plan.length - 1].bars).toBe(4);
        });

        it("carries each section's layers", () => {
            const [first] = Arrangement.buildSections({
                mainLength: 48,
                sections: SECTIONS,
            });

            expect(first.layers).toEqual(["drums"]);
        });

        it("plays everything when a station declares no sections", () => {
            const plan = Arrangement.buildSections({
                mainLength: 32,
                sections: undefined,
            });

            expect(plan).toHaveLength(1);
            expect(plan[0].layers).toContain("drums");
            expect(plan[0].layers).toContain("loops");
        });

        it("falls back to every layer for a name the arc does not define", () => {
            const plan = Arrangement.buildSections({
                mainLength: 8,
                sections: { ...SECTIONS, arc: ["mystery"] },
            });

            expect(plan[0].layers).toContain("drums");
        });
    });

    describe("stretchSections", () => {
        it("repeats the middle to fill a longer track", () => {
            const result = Arrangement.stretchSections(
                ["intro", "a", "b", "outro"],
                7
            );

            expect(result).toEqual(["intro", "a", "b", "a", "b", "a", "outro"]);
        });

        /** A track that loses its opening or ending has lost the arc. */
        it("keeps the first and last when the track is shorter", () => {
            const result = Arrangement.stretchSections(
                ["intro", "a", "b", "c", "outro"],
                3
            );

            expect(result).toEqual(["intro", "a", "outro"]);
        });

        it("gives a single-section track the opening", () => {
            expect(
                Arrangement.stretchSections(["intro", "a", "outro"], 1)
            ).toEqual(["intro"]);
        });

        it("handles an arc with no middle", () => {
            const result = Arrangement.stretchSections(["intro", "outro"], 4);

            expect(result).toHaveLength(4);
            expect(result[0]).toBe("intro");
            expect(result[3]).toBe("outro");
        });

        it("survives an empty arc", () => {
            expect(Arrangement.stretchSections([], 3)).toEqual([
                "full",
                "full",
                "full",
            ]);
        });
    });

    describe("plan", () => {
        it("keeps the station's intro and outro", () => {
            const result = Arrangement.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 0.5,
            });

            expect(result.introLength).toBe(1);
            expect(result.outroLength).toBe(3);
        });

        it("totals intro, main and outro", () => {
            const result = Arrangement.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 0.5,
            });

            expect(result.numMeasures).toBe(
                result.introLength + result.mainLength + result.outroLength
            );
        });

        it("ends on a whole number of progression cycles", () => {
            const results = Array.from({ length: 50 }, (_unused, index) =>
                Arrangement.plan({
                    arrangement: ARRANGEMENT,
                    progressionLength: 6,
                    seed: index * 0.21,
                })
            );

            expect(results.every((plan) => plan.mainLength % 6 === 0)).toBe(
                true
            );
        });

        it("is stable for a given seed", () => {
            const first = Arrangement.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 3.14,
            });
            const second = Arrangement.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 3.14,
            });

            expect(first).toEqual(second);
        });

        it("always leaves at least one cycle, even for a long progression", () => {
            const result = Arrangement.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 32,
                seed: 0.1,
            });

            expect(result.mainLength).toBe(32);
        });

        it("varies length across seeds", () => {
            const lengths = new Set(
                Array.from(
                    { length: 40 },
                    (_unused, index) =>
                        Arrangement.plan({
                            arrangement: ARRANGEMENT,
                            progressionLength: 4,
                            seed: index * 0.37,
                        }).mainLength
                )
            );

            expect(lengths.size).toBeGreaterThan(1);
        });
    });

    describe("forContext", () => {
        it("derives its length from the track id, not its mood", () => {
            const station = stationWith();
            const first = Arrangement.forContext(
                MusicTheory.resolve(
                    TrackSeedFactory.build({ energy: 0.2, id: "a" })
                ),
                station
            );
            const second = Arrangement.forContext(
                MusicTheory.resolve(
                    TrackSeedFactory.build({ energy: 0.9, id: "a" })
                ),
                station
            );

            expect(first.mainLength).toBe(second.mainLength);
        });
    });
});

function stationWith(): StationConfig {
    return {
        arrangement: { intro: 1, measures: { max: 48, min: 32 }, outro: 3 },
        bpm: 90,
        fadeOutDuration: 8,
        id: "test",
        layers: {},
        name: "Test",
        repitchTolerance: 0.04,
    };
}
