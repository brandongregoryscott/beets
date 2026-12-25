import type { PreparedSample } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { ProductionFixture } from "../test/production-fixture.ts";
import { ProductionPreview } from "../test/production-preview.ts";
import { MusicTheory } from "./music-theory.ts";
import { SampleComposition } from "./sample-composition.ts";

const CONTEXT = MusicTheory.resolve(TrackSeedFactory.build());

const LIBRARY: Record<string, PreparedSample> = {
    "test/in-key-a": loop("test/in-key-a", CONTEXT.tonic, CONTEXT.mode),
    "test/in-key-b": loop("test/in-key-b", CONTEXT.tonic, CONTEXT.mode),
    "test/other-group": {
        ...loop("test/other-group", CONTEXT.tonic, CONTEXT.mode),
        group: "guitar",
    },
    "test/wrong-key": loop("test/wrong-key", "Gb", CONTEXT.mode),
    "test/wrong-mode": loop("test/wrong-mode", CONTEXT.tonic, "locrian"),
};

function loop(id: string, key: string, mode: string): PreparedSample {
    return PreparedSampleFactory.build({
        bars: 2,
        duration: 5.333333,
        file: `${id}.mp3`,
        fit: "rhythmic",
        group: "rhodes",
        id,
        key,
        keyConfidence: 1,
        mode,
        type: "loop",
    });
}

describe("ProductionPreview.compose and SampleComposition.compose for loops", () => {
    describe("Loop production descriptions", () => {
        describe("recorded choices", () => {
            it("shows nothing for a station with no loops layer", () => {
                expect(preview(stationWith(undefined))).toBeUndefined();
            });

            it("counts only the loops that could have been chosen", () => {
                const result = preview(stationWith({ group: "rhodes" }));

                expect(result?.candidateCount).toBe(2);
            });

            it("shows nothing when no loop is in the track's key", () => {
                const station = stationWith({ group: "rhodes" });
                const result = ProductionPreview.compose({
                    bpm: 90,
                    context: { ...CONTEXT, mode: "phrygian", tonic: "Gb" },
                    library: LIBRARY,
                    mainLength: 8,
                    station,
                }).loops;

                expect(result).toBeUndefined();
            });

            it("reports how often the loop repeats across the track", () => {
                const result = preview(stationWith({ group: "rhodes" }));

                // 8 bars of music, 2-bar loops
                expect(result?.repeats).toBe(4);
            });

            it("reports the rate a faster track plays it at", () => {
                const result = ProductionPreview.compose({
                    bpm: 99,
                    context: CONTEXT,
                    library: LIBRARY,
                    mainLength: 8,
                    station: stationWith({ group: "rhodes" }),
                }).loops;

                expect(result?.rate).toBeCloseTo(1.1);
            });

            it("names the loop playback will actually use", () => {
                const station = stationWith({ group: "rhodes" });
                const result = preview(station);
                const played = SampleComposition.compose({
                    bpm: 90,
                    context: CONTEXT,
                    library: LIBRARY,
                    startMeasure: 1,
                    station,
                    totalMeasures: 8,
                });

                expect(played.sampleIds).toEqual([result?.sampleId]);
                expect(
                    played.triggers.filter(
                        (trigger) => trigger.sampleId === result?.sampleId
                    )
                ).toHaveLength(result?.repeats ?? 0);
            });
        });
    });

    function preview(station: StationConfig) {
        return ProductionPreview.compose({
            bpm: 90,
            context: CONTEXT,
            library: LIBRARY,
            mainLength: 8,
            station,
        }).loops;
    }

    function stationWith(
        loops: StationConfig["layers"]["loops"]
    ): StationConfig {
        return {
            arrangement: { intro: 0, measures: { max: 8, min: 8 }, outro: 0 },
            bpm: 90,
            fadeOutDuration: 4,
            id: "test",
            layers: loops == null ? {} : { loops },
            name: "Test",
            repitchTolerance: 0.15,
        };
    }

    describe("recorded production", () => {
        it.each([false, true])(
            "matches recorded production with reversed library=%s",
            (reverse) => {
                const { options, played } = ProductionFixture.build(reverse);
                const loop = ProductionPreview.compose({
                    ...options,
                    bpm: 93,
                    mainLength: 8,
                }).loops;

                expect(loop?.sampleId).toBe(played.samples.loops);
                expect(loop?.rate).toBeCloseTo(93 / 90);
                expect(loop?.repeats).toBe(2);
                expect(
                    played.triggers.filter(
                        (trigger) => trigger.sampleId === loop?.sampleId
                    )
                ).toHaveLength(loop?.repeats ?? 0);
            }
        );
    });
});
