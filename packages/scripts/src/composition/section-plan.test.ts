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
