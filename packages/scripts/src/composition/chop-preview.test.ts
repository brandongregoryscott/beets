import type { PreparedSample, SampleTrigger } from "@beets/common";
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
    "test/break-a": chopSource("test/break-a", [0, 0.5, 1, 1.5]),
    "test/break-b": chopSource("test/break-b", [0, 0.25, 0.75]),
    "test/other": { ...chopSource("test/other", [0, 0.5]), group: "funk" },
    "test/percussive": {
        ...chopSource("test/percussive", [0, 0.5]),
        group: "percussive",
        key: null,
        mode: null,
    },
    "test/unsliced": { ...chopSource("test/unsliced", []), slices: undefined },
};

function chopSource(id: string, slices: number[]): PreparedSample {
    return PreparedSampleFactory.build({
        bars: 4,
        duration: 10.666667,
        file: `${id}.mp3`,
        fit: "rhythmic",
        group: "soul",
        id,
        key: "E",
        keyConfidence: 0.8,
        mode: "major",
        slices,
        type: "chop-source",
    });
}

describe("ProductionPreview.compose and SampleComposition.compose for chops", () => {
    describe("Chop production descriptions", () => {
        describe("recorded choices", () => {
            it("shows nothing for a station with no chops layer", () => {
                expect(preview(stationWith(undefined))).toBeUndefined();
            });

            it("shows nothing for a genre it does not know", () => {
                expect(
                    preview(stationWith({ genre: "polka" }))
                ).toBeUndefined();
            });

            it("skips a source with no slices", () => {
                const result = preview(stationWith({ genre: "boombap" }));

                expect(result?.sampleId).not.toBe("test/unsliced");
            });

            it("counts only the sources the layer can draw from", () => {
                const result = preview(
                    stationWith({ genre: "boombap", group: "soul" })
                );

                expect(result?.candidateCount).toBe(2);
            });

            it("gives one lane per slice, one character per step", () => {
                const result = preview(
                    stationWith({ genre: "boombap", group: "soul" })
                );
                const lanes = Object.values(result?.lanes ?? {});

                expect(lanes).toHaveLength(result?.sliceCount ?? 0);

                lanes.forEach((lane) => {
                    expect(lane).toHaveLength(16);
                    expect(/^[x-]+$/.test(lane)).toBe(true);
                });
            });

            it("reports the shift into the track's key", () => {
                const result = preview(
                    stationWith({ genre: "boombap", group: "soul" })
                );

                expect(result?.transpose).toBeDefined();
                expect(Math.abs(result?.transpose ?? 0)).toBeLessThanOrEqual(6);
            });

            it("leaves an unpitched source unshifted", () => {
                const result = preview(
                    stationWith({ genre: "boombap", group: "percussive" })
                );

                expect(result?.transpose).toBeUndefined();
            });

            it("shows exactly what playback will do", () => {
                const station = stationWith({
                    genre: "boombap",
                    group: "soul",
                });
                const result = preview(station);
                const source = LIBRARY[result?.sampleId ?? ""];
                const played = SampleComposition.compose({
                    bpm: 90,
                    context: MusicTheory.resolve(TrackSeedFactory.build()),
                    library: LIBRARY,
                    startMeasure: START_MEASURE,
                    station,
                    totalMeasures: 1,
                });

                expect(played.sampleIds).toEqual([result?.sampleId]);
                expect(lanesOf(played.triggers, source)).toEqual(result?.lanes);
            });
        });
    });

    /** Rebuilds the preview's lane shape from what composition actually emitted. */
    function lanesOf(
        triggers: SampleTrigger[],
        source: PreparedSample
    ): Record<string, string> {
        const slices = source.slices ?? [];

        return Object.fromEntries(
            slices.map((offset, slice) => [
                `slice ${String(slice + 1)}`,
                Array.from({ length: 16 }, (_unused, step) =>
                    triggers.some(
                        (trigger) =>
                            trigger.offset === offset &&
                            stepOf(String(trigger.time)) === step
                    )
                        ? "x"
                        : "-"
                ).join(""),
            ])
        );
    }

    function preview(station: StationConfig) {
        return ProductionPreview.compose({
            context: MusicTheory.resolve(TrackSeedFactory.build()),
            library: LIBRARY,
            station,
        }).chops;
    }

    /** Sixteenth within the bar, from a bars:beats:sixteenths transport time. */
    function stepOf(time: string): number {
        const [, beats, sixteenths] = time.split(":").map(Number);

        return beats * 4 + sixteenths;
    }

    function stationWith(
        chops: StationConfig["layers"]["chops"]
    ): StationConfig {
        return {
            arrangement: { intro: 0, measures: { max: 4, min: 4 }, outro: 0 },
            bpm: 90,
            fadeOutDuration: 4,
            id: "test",
            layers: chops == null ? {} : { chops },
            name: "Test",
            repitchTolerance: 0.04,
        };
    }

    describe("recorded production", () => {
        it.each([false, true])(
            "matches recorded production with reversed library=%s",
            (reverse) => {
                const { options, played } = ProductionFixture.build(reverse);

                expect(ProductionPreview.compose(options).chops?.sampleId).toBe(
                    played.samples.chops
                );
            }
        );
    });
});
