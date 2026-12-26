import { describe, expect, it } from "vitest";
import { ProductionFixture } from "../../test/production-fixture.ts";
import { SectionPlan } from "../section-plan.ts";
import { Bass } from "./bass.ts";
import { Chops } from "./chops.ts";
import { Drums } from "./drums.ts";
import { Fx } from "./fx.ts";
import { Loops } from "./loops.ts";

const options = ProductionFixture.build();

const input = freeze({
    ...options,
    bpm: options.station.bpm,
    sections: SectionPlan.build({
        mainLength: 8,
        sections: options.station.sections,
    }),
    startMeasure: 2,
});

/** One contract shared by every rhythmic layer. Layers can be rerun on the same inputs without coordinator state. */
describe("Rhythmic layers", () => {
    it.each([
        {
            compose: () =>
                Bass.compose({
                    ...input,
                    layer: { patterns: ["x---------------"] },
                }),
            layer: "bass",
        },
        {
            compose: () =>
                Chops.compose({ ...input, layer: { genre: "boombap" } }),
            layer: "chops",
        },
        {
            compose: () =>
                Drums.compose({
                    ...input,
                    layer: { genre: "boombap", roles: ["kick"] },
                }),
            layer: "drums",
        },
        {
            compose: () =>
                Fx.compose({ ...input, layer: { onSection: 1, perBar: 1 } }),
            layer: "fx",
        },
        {
            compose: () => Loops.compose({ ...input, layer: {} }),
            layer: "loops",
        },
    ])(
        "$layer respects section rests and the supplied offset without mutating its inputs",
        ({ compose, layer }) => {
            const first = compose();

            expect(first).toEqual(compose());
            expect(first.length).toBeGreaterThan(0);

            for (const trigger of first) {
                expect(trigger.layer).toBe(layer);

                const measure = Number(String(trigger.time).split(":")[0]);

                // Four resting bars, then four playing bars, after a two-bar intro.
                expect(measure).toBeGreaterThanOrEqual(6);
                expect(measure).toBeLessThan(10);
            }
        }
    );
});

function freeze<TValue>(value: TValue): TValue {
    if (value != null && typeof value === "object") {
        Object.values(value).forEach((child: unknown) => freeze(child));

        Object.freeze(value);
    }

    return value;
}
