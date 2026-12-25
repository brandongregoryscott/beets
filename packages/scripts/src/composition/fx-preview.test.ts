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

const MAIN_LENGTH = 8;

const LIBRARY: Record<string, PreparedSample> = {
    "test/bass": PreparedSampleFactory.build({
        group: "bass",
        id: "test/bass",
    }),
    "test/kick": PreparedSampleFactory.build({ id: "test/kick", role: "kick" }),
    "test/vox-a": PreparedSampleFactory.build({
        group: "vox",
        id: "test/vox-a",
    }),
    "test/vox-b": PreparedSampleFactory.build({
        group: "vox",
        id: "test/vox-b",
    }),
};

describe("ProductionPreview.compose and SampleComposition.compose for FX", () => {
    describe("FX production descriptions", () => {
        describe("recorded choices", () => {
            it("shows nothing for a station with no fx layer", () => {
                expect(preview(stationWith(undefined))).toBeUndefined();
            });

            it("counts what the layer can draw from, minus the bass", () => {
                const result = preview(
                    stationWith({ onSection: 1, perBar: 0 })
                );

                expect(result?.poolSize).toBe(2);
            });

            it("has no hits when the station asks for none", () => {
                const result = preview(
                    stationWith({ onSection: 0, perBar: 0 })
                );

                expect(result?.hits).toEqual([]);
            });

            it("opens a section when the station always asks for one", () => {
                const result = preview(
                    stationWith({ onSection: 1, perBar: 0 })
                );

                expect(result?.hits[0]?.step).toBe(0);
                expect(result?.hits[0]?.measure).toBe(0);
            });

            it("shows the hits playback will actually place", () => {
                const station = stationWith({ onSection: 1, perBar: 0.5 });
                const result = preview(station);
                const played = SampleComposition.compose({
                    bpm: 90,
                    context: CONTEXT,
                    library: LIBRARY,
                    startMeasure: 0,
                    station,
                    totalMeasures: MAIN_LENGTH,
                });

                const fxTriggers = played.triggers.filter(
                    (trigger) => trigger.sampleId !== "test/bass"
                );

                expect(
                    fxTriggers.map(
                        (trigger) =>
                            `${String(trigger.time)} ${trigger.sampleId}`
                    )
                ).toEqual(
                    result?.hits.map(
                        (hit) =>
                            `${String(hit.measure)}:${String(Math.floor(hit.step / 4))}:${String(hit.step % 4)} ${hit.sampleId}`
                    )
                );
            });
        });
    });

    function preview(station: StationConfig) {
        return ProductionPreview.compose({
            context: CONTEXT,
            library: LIBRARY,
            mainLength: MAIN_LENGTH,
            station,
        }).fx;
    }

    function stationWith(fx: StationConfig["layers"]["fx"]): StationConfig {
        return {
            arrangement: { intro: 0, measures: { max: 8, min: 8 }, outro: 0 },
            bpm: 90,
            fadeOutDuration: 4,
            id: "test",
            layers:
                fx == null
                    ? {}
                    : {
                          bass: { group: "bass", patterns: ["x---"] },
                          fx,
                      },
            name: "Test",
            repitchTolerance: 0.04,
        };
    }

    describe("recorded production", () => {
        it.each([false, true])(
            "matches recorded production with reversed library=%s",
            (reverse) => {
                const { options, played } = ProductionFixture.build(reverse);
                const { fx } = ProductionPreview.compose({
                    ...options,
                    mainLength: 8,
                });

                expect(fx?.hits.map((hit) => hit.sampleId)).toEqual(
                    played.samples.fx
                );
            }
        );
    });
});
