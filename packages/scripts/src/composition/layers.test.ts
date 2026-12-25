import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { ProductionFixture } from "../test/production-fixture.ts";
import { Ambience } from "./layers/ambience.ts";
import { Bass } from "./layers/bass.ts";
import { Chops } from "./layers/chops.ts";
import { Drums } from "./layers/drums.ts";
import { Fx } from "./layers/fx.ts";
import { Loops } from "./layers/loops.ts";
import { SectionPlan } from "./section-plan.ts";

const { options } = ProductionFixture.build(false);

const input = freeze({
    ...options,
    bpm: options.station.bpm,
    sections: SectionPlan.build({
        mainLength: 8,
        sections: options.station.sections,
    }),
    startMeasure: 2,
});

/** Layers can be rerun on the same inputs without coordinator state. */
describe("Ambience, Bass, Chops, Drums, Fx, Loops", () => {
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
            expect(first?.triggers.length).toBeGreaterThan(0);

            for (const trigger of first?.triggers ?? []) {
                expect(trigger.layer).toBe(layer);

                const measure = Number(String(trigger.time).split(":")[0]);

                // Four resting bars, then four playing bars, after a two-bar intro.
                expect(measure).toBeGreaterThanOrEqual(6);
                expect(measure).toBeLessThan(10);
            }
        }
    );

    it("keeps ambience independent of rhythmic sections and retains every explicitly selected bed", () => {
        const library = {
            "test/bed": PreparedSampleFactory.build({
                id: "test/bed",
                type: "ambience",
            }),
        };
        const beds = Ambience.compose(
            freeze({
                ...input,
                layer: {
                    sampleIds: ["test/bed", "test/second-bed"],
                    volume: 0.2,
                },
                library,
            })
        );

        expect(beds).toEqual([
            { sampleId: "test/bed", volume: 0.2 },
            { sampleId: "test/second-bed", volume: 0.2 },
        ]);
    });
});

function freeze<TValue>(value: TValue): TValue {
    if (value != null && typeof value === "object") {
        Object.values(value).forEach((child: unknown) => freeze(child));

        Object.freeze(value);
    }

    return value;
}
