import { sumBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import type { StationSections } from "../types/index.ts";
import { SectionPlan } from "./section-plan.ts";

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

describe("SectionPlan", () => {
    describe("build", () => {
        it("covers the whole track", () => {
            const plan = SectionPlan.build({
                mainLength: 48,
                sections: SECTIONS,
            });
            const covered = sumBy(plan, (section) => section.bars);

            expect(covered).toBe(48);
        });

        it("starts each section where the last one ended", () => {
            const plan = SectionPlan.build({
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
            const plan = SectionPlan.build({
                mainLength: 44,
                sections: SECTIONS,
            });

            expect(plan[plan.length - 1].bars).toBe(4);
        });

        it("carries each section's layers", () => {
            const [first] = SectionPlan.build({
                mainLength: 48,
                sections: SECTIONS,
            });

            expect(first.layers).toEqual(["drums"]);
        });

        it("plays everything when a station declares no sections", () => {
            const plan = SectionPlan.build({
                mainLength: 32,
                sections: undefined,
            });

            expect(plan).toHaveLength(1);
            expect(plan[0].layers).toContain("drums");
            expect(plan[0].layers).toContain("loops");
        });

        it("falls back to every layer for a name the arc does not define", () => {
            const plan = SectionPlan.build({
                mainLength: 8,
                sections: { ...SECTIONS, arc: ["mystery"] },
            });

            expect(plan[0].layers).toContain("drums");
        });
    });

    describe("progressFor", () => {
        const options = {
            bpm: 90,
            introBars: 1,
            mainLength: 48,
            positionSeconds: 0,
        };

        /** The intro is silence: the arc has not started yet. */
        it("stays at zero through the intro", () => {
            expect(
                SectionPlan.progressFor({ ...options, positionSeconds: 2 })
            ).toBe(0);
        });

        it("is half way at half the music", () => {
            // A bar is 2.667s at 90bpm; 1 intro bar plus 24 of 48
            const result = SectionPlan.progressFor({
                ...options,
                positionSeconds: (1 + 24) * (4 / 90) * 60,
            });

            expect(result).toBeCloseTo(0.5, 5);
        });

        it("reaches one at the last bar of music", () => {
            const result = SectionPlan.progressFor({
                ...options,
                positionSeconds: (1 + 48) * (4 / 90) * 60,
            });

            expect(result).toBe(1);
        });

        it("does not run past one during the outro", () => {
            const result = SectionPlan.progressFor({
                ...options,
                positionSeconds: 600,
            });

            expect(result).toBe(1);
        });

        it("is zero for a track with no music", () => {
            expect(SectionPlan.progressFor({ ...options, mainLength: 0 })).toBe(
                0
            );
        });
    });

    describe("startSecondsFor", () => {
        const section = {
            bars: 8,
            layers: ["drums"],
            name: "full",
            startMeasure: 16,
        };

        it("is the bar the section starts on, in seconds", () => {
            const result = SectionPlan.startSecondsFor({
                bpm: 90,
                introBars: 0,
                section,
            });

            expect(result).toBeCloseTo(16 * (4 / 90) * 60, 5);
        });

        it("counts the intro, since the transport does", () => {
            const result = SectionPlan.startSecondsFor({
                bpm: 90,
                introBars: 2,
                section,
            });

            expect(result).toBeCloseTo(18 * (4 / 90) * 60, 5);
        });

        it("is the start of the track for the first section", () => {
            const result = SectionPlan.startSecondsFor({
                bpm: 90,
                introBars: 0,
                section: { ...section, startMeasure: 0 },
            });

            expect(result).toBe(0);
        });

        /** Seeking to a section should put the playhead on that section. */
        it("inverts progressFor", () => {
            const positionSeconds = SectionPlan.startSecondsFor({
                bpm: 90,
                introBars: 1,
                section,
            });

            const progress = SectionPlan.progressFor({
                bpm: 90,
                introBars: 1,
                mainLength: 32,
                positionSeconds,
            });

            expect(progress).toBeCloseTo(16 / 32, 5);
        });
    });

    describe("stretch", () => {
        it("repeats the middle to fill a longer track", () => {
            const result = SectionPlan.stretch(["intro", "a", "b", "outro"], 7);

            expect(result).toEqual(["intro", "a", "b", "a", "b", "a", "outro"]);
        });

        /** A track that loses its opening or ending has lost the arc. */
        it("keeps the first and last when the track is shorter", () => {
            const result = SectionPlan.stretch(
                ["intro", "a", "b", "c", "outro"],
                3
            );

            expect(result).toEqual(["intro", "a", "outro"]);
        });

        it("gives a single-section track the opening", () => {
            expect(SectionPlan.stretch(["intro", "a", "outro"], 1)).toEqual([
                "intro",
            ]);
        });

        it("handles an arc with no middle", () => {
            const result = SectionPlan.stretch(["intro", "outro"], 4);

            expect(result).toHaveLength(4);
            expect(result[0]).toBe("intro");
            expect(result[3]).toBe("outro");
        });

        it("survives an empty arc", () => {
            expect(SectionPlan.stretch([], 3)).toEqual([
                "full",
                "full",
                "full",
            ]);
        });
    });
});
