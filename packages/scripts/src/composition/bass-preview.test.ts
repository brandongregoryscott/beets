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
    "test/bass": PreparedSampleFactory.build({
        group: "bass",
        id: "test/bass",
        pitch: "C",
    }),
};

const PATTERNS = ["x---x---x-x-----", "x-------x---x---", "x---x-------x---"];

describe("ProductionPreview.compose and SampleComposition.compose for bass", () => {
    describe("Bass production descriptions", () => {
        describe("recorded choices", () => {
            it("shows nothing for a station with no bass layer", () => {
                expect(preview(stationWith(undefined))).toBeUndefined();
            });

            it("shows nothing when the layer has no patterns", () => {
                expect(preview(stationWith(bassWith({ patterns: [] })))).toBe(
                    undefined
                );
            });

            it("counts the patterns the seed chose between", () => {
                const result = preview(stationWith(bassWith({})));

                expect(result?.patternCount).toBe(PATTERNS.length);
                expect(PATTERNS).toContain(result?.pattern);
            });

            it("gives one root per step of the progression", () => {
                const result = preview(stationWith(bassWith({})));

                expect(result?.roots).toHaveLength(
                    CONTEXT.chordProgression.length
                );
            });

            /** Bass lines are measured from each sample's own pitch. */
            it("measures from the sample's own pitch, not the fallback", () => {
                const result = preview(
                    stationWith(bassWith({ rootPitch: "D" }))
                );
                const fromC = preview(
                    stationWith(bassWith({ rootPitch: "C" }))
                );

                expect(result?.rootPitch).toBe("C");
                expect(result?.transposes).toEqual(fromC?.transposes);
            });

            it("falls back to the layer's pitch when prep read none", () => {
                const unpitched = {
                    "test/bass": PreparedSampleFactory.build({
                        group: "bass",
                        id: "test/bass",
                    }),
                };
                const fromC = ProductionPreview.compose({
                    context: CONTEXT,
                    library: unpitched,
                    station: stationWith(bassWith({ rootPitch: "C" })),
                }).bass;
                const fromD = ProductionPreview.compose({
                    context: CONTEXT,
                    library: unpitched,
                    station: stationWith(bassWith({ rootPitch: "D" })),
                }).bass;

                fromC?.transposes.forEach((transpose, index) => {
                    expect(fromD?.transposes[index]).toBe(transpose - 2);
                });
            });

            it("shows the transposes playback will actually use", () => {
                const station = stationWith(bassWith({}));
                const result = preview(station);
                const played = SampleComposition.compose({
                    bpm: 90,
                    context: CONTEXT,
                    library: LIBRARY,
                    startMeasure: 1,
                    station,
                    totalMeasures: CONTEXT.chordProgression.length,
                });
                const perBar = new Map<string, number | undefined>();

                played.triggers.forEach((trigger) => {
                    const [bar] = String(trigger.time).split(":");

                    perBar.set(bar, trigger.transpose);
                });

                expect([...perBar.values()]).toEqual(result?.transposes);
            });
        });
    });

    function bassWith(
        overrides: Partial<NonNullable<StationConfig["layers"]["bass"]>>
    ) {
        return {
            patterns: PATTERNS,
            rootPitch: "C",
            sample: "test/bass",
            ...overrides,
        };
    }

    function preview(station: StationConfig) {
        return ProductionPreview.compose({
            context: CONTEXT,
            library: LIBRARY,
            station,
        }).bass;
    }

    function stationWith(bass: StationConfig["layers"]["bass"]): StationConfig {
        return {
            arrangement: { intro: 0, measures: { max: 8, min: 8 }, outro: 0 },
            bpm: 90,
            fadeOutDuration: 4,
            id: "test",
            layers: bass == null ? {} : { bass },
            name: "Test",
            repitchTolerance: 0.04,
        };
    }

    describe("recorded production", () => {
        it.each([false, true])(
            "matches recorded production with reversed library=%s",
            (reverse) => {
                const { options, played } = ProductionFixture.build(reverse);

                expect(ProductionPreview.compose(options).bass?.sampleId).toBe(
                    played.samples.bass
                );
            }
        );
    });
});
