import type { PreparedSample } from "@beets/common";
import { DrumRoles } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { ProductionFixture } from "../test/production-fixture.ts";
import { ProductionPreview } from "../test/production-preview.ts";
import { MusicTheory } from "./music-theory.ts";
import { SampleComposition } from "./sample-composition.ts";

const START_MEASURE = 1;

const LIBRARY: Record<string, PreparedSample> = {
    "test/kick-a": drum("test/kick-a", DrumRoles.Kick),
    "test/kick-b": drum("test/kick-b", DrumRoles.Kick),
    "test/snare-a": drum("test/snare-a", DrumRoles.Snare),
};

const STATION = stationWith({ genre: "boombap" });

function drum(id: string, role: (typeof DrumRoles)[keyof typeof DrumRoles]) {
    return PreparedSampleFactory.build({
        bank: "kit",
        file: `${id}.mp3`,
        id,
        role,
    });
}

function stationWith(drums: StationConfig["layers"]["drums"]): StationConfig {
    return {
        arrangement: { intro: 0, measures: { max: 4, min: 4 }, outro: 0 },
        bpm: 90,
        fadeOutDuration: 4,
        id: "test",
        layers: drums == null ? {} : { drums },
        name: "Test",
        repitchTolerance: 0.04,
    };
}

describe("ProductionPreview.compose and SampleComposition.compose for drums", () => {
    describe("Drum production descriptions", () => {
        describe("rows", () => {
            it("shows nothing for a station with no drums layer", () => {
                expect(rows(stationWith(undefined))).toEqual([]);
            });

            it("shows nothing for a genre it does not know", () => {
                expect(rows(stationWith({ genre: "polka" }))).toEqual([]);
            });

            it("counts the samples each role could have drawn from", () => {
                const kick = rows(STATION).find(
                    (row) => row.role === DrumRoles.Kick
                );

                expect(kick?.candidateCount).toBe(2);
            });

            it("shows exactly what playback will do", () => {
                const played = SampleComposition.compose({
                    bpm: 90,
                    context: MusicTheory.resolve(TrackSeedFactory.build()),
                    library: LIBRARY,
                    startMeasure: START_MEASURE,
                    station: STATION,
                    totalMeasures: 1,
                });

                rows(STATION).forEach((row) => {
                    expect(played.sampleIds).toContain(row.sampleId);
                    expect(patternOf(played, row.sampleId)).toBe(row.pattern);
                });
            });
        });
    });

    /** Rebuilds a lane from the triggers composition emitted for one sample. */
    type PatternOfPlayed = { triggers: { sampleId: string; time: unknown }[] };

    function patternOf(played: PatternOfPlayed, sampleId: string): string {
        const steps = played.triggers
            .filter((trigger) => trigger.sampleId === sampleId)
            .map((trigger) => stepOf(String(trigger.time)));

        return Array.from({ length: 16 }, (_unused, step) =>
            steps.includes(step) ? "x" : "-"
        ).join("");
    }

    function rows(station: StationConfig) {
        return ProductionPreview.compose({
            context: MusicTheory.resolve(TrackSeedFactory.build()),
            library: LIBRARY,
            station,
        }).drums;
    }

    /** Sixteenth within the bar, from a bars:beats:sixteenths transport time. */
    function stepOf(time: string): number {
        const [, beats, sixteenths] = time.split(":").map(Number);

        return beats * 4 + sixteenths;
    }

    describe("recorded production", () => {
        it.each([false, true])(
            "matches recorded production with reversed library=%s",
            (reverse) => {
                const { options, played } = ProductionFixture.build(reverse);

                expect(
                    ProductionPreview.compose(options).drums[0]?.sampleId
                ).toBe(played.samples.drums?.kick);
            }
        );
    });
});
