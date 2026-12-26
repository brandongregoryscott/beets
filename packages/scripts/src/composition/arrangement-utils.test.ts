import { describe, expect, it } from "vitest";
import type { StationArrangement, StationConfig } from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { ArrangementUtils } from "./arrangement-utils.ts";
import { MusicTheory } from "./music-theory.ts";
import { Producer } from "./producer.ts";

const ARRANGEMENT: StationArrangement = {
    intro: 1,
    measures: { max: 16, min: 8 },
    outro: 3,
};

describe("ArrangementUtils", () => {
    describe("plan", () => {
        it("keeps the station's intro and outro", () => {
            const result = ArrangementUtils.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 0.5,
            });

            expect(result.introLength).toBe(1);
            expect(result.outroLength).toBe(3);
        });

        it("totals intro, main and outro", () => {
            const result = ArrangementUtils.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 0.5,
            });

            expect(result.numMeasures).toBe(
                result.introLength + result.mainLength + result.outroLength
            );
        });

        it("ends on a whole number of progression cycles", () => {
            const results = Array.from({ length: 50 }, (_unused, index) =>
                ArrangementUtils.plan({
                    arrangement: ARRANGEMENT,
                    progressionLength: 6,
                    seed: index * 0.21,
                })
            );

            expect(results.every((plan) => plan.mainLength % 6 === 0)).toBe(
                true
            );
        });

        it("is stable for a given seed", () => {
            const first = ArrangementUtils.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 3.14,
            });
            const second = ArrangementUtils.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 4,
                seed: 3.14,
            });

            expect(first).toEqual(second);
        });

        it("always leaves at least one cycle, even for a long progression", () => {
            const result = ArrangementUtils.plan({
                arrangement: ARRANGEMENT,
                progressionLength: 32,
                seed: 0.1,
            });

            expect(result.mainLength).toBe(32);
        });

        it("varies length across seeds", () => {
            const lengths = new Set(
                Array.from(
                    { length: 40 },
                    (_unused, index) =>
                        ArrangementUtils.plan({
                            arrangement: ARRANGEMENT,
                            progressionLength: 4,
                            seed: index * 0.37,
                        }).mainLength
                )
            );

            expect(lengths.size).toBeGreaterThan(1);
        });
    });

    describe("forContext", () => {
        /** A separately seeded plan can disagree with the generated length. */
        it("is the length a track is actually built to", () => {
            const seed = TrackSeedFactory.build();
            const station = stationWith();
            const library = {};

            const arrangement = ArrangementUtils.forContext(
                MusicTheory.resolve(seed),
                station
            );
            const { track } = Producer.produce({ library, seed, station });

            expect(track.numMeasures).toBe(
                station.arrangement.intro +
                    arrangement.mainLength +
                    station.arrangement.outro
            );
        });

        it("derives its length from the track id, not its mood", () => {
            const station = stationWith();
            const first = ArrangementUtils.forContext(
                MusicTheory.resolve(
                    TrackSeedFactory.build({ energy: 0.2, id: "a" })
                ),
                station
            );
            const second = ArrangementUtils.forContext(
                MusicTheory.resolve(
                    TrackSeedFactory.build({ energy: 0.9, id: "a" })
                ),
                station
            );

            expect(first.mainLength).toBe(second.mainLength);
        });
    });
});

function stationWith(): StationConfig {
    return {
        arrangement: { intro: 1, measures: { max: 48, min: 32 }, outro: 3 },
        bpm: 90,
        fadeOutDuration: 8,
        id: "test",
        layers: {},
        name: "Test",
        repitchTolerance: 0.04,
    };
}
