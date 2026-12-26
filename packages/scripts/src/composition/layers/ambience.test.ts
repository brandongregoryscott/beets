import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { ProductionFixture } from "../../test/production-fixture.ts";
import { SectionPlan } from "../section-plan.ts";
import { Ambience } from "./ambience.ts";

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

describe("Ambience", () => {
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
