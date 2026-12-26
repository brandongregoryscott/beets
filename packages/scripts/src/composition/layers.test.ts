import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { ProductionFixture } from "../test/production-fixture.ts";
import { Arrangement } from "./arrangement.ts";
import { Layers } from "./layers.ts";

const options = ProductionFixture.build();

const input = freeze({
    ...options,
    bpm: options.station.bpm,
    sections: Arrangement.buildSections({
        mainLength: 8,
        sections: options.station.sections,
    }),
    startMeasure: 2,
});

describe("Layers", () => {
    /** One contract shared by every rhythmic layer. Layers can be rerun on the same inputs without coordinator state. */
    describe("rhythmic layers", () => {
        it.each([
            {
                compose: () =>
                    Layers.bass({
                        ...input,
                        layer: { patterns: ["x---------------"] },
                    }),
                layer: "bass",
            },
            {
                compose: () =>
                    Layers.chops({ ...input, layer: { genre: "boombap" } }),
                layer: "chops",
            },
            {
                compose: () =>
                    Layers.drums({
                        ...input,
                        layer: { genre: "boombap", roles: ["kick"] },
                    }),
                layer: "drums",
            },
            {
                compose: () =>
                    Layers.fx({ ...input, layer: { onSection: 1, perBar: 1 } }),
                layer: "fx",
            },
            {
                compose: () => Layers.loops({ ...input, layer: {} }),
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

    describe("ambience", () => {
        it("keeps ambience independent of rhythmic sections and retains every explicitly selected bed", () => {
            const library = {
                "test/bed": PreparedSampleFactory.build({
                    id: "test/bed",
                    type: "ambience",
                }),
            };
            const beds = Layers.ambience(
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
});

function freeze<TValue>(value: TValue): TValue {
    if (value != null && typeof value === "object") {
        Object.values(value).forEach((child: unknown) => freeze(child));

        Object.freeze(value);
    }

    return value;
}
