import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { recipeFixture } from "../test/recipe-fixture.ts";
import { Producer } from "./producer.ts";

const STATION: StationConfig = {
    ...recipeFixture(),
    bpm: 90,
    repitchTolerance: 0.04,
};

describe("Producer", () => {
    describe(".produce", () => {
        describe("tempo", () => {
            it("keeps a tempo already inside the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 88 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(88);
            });

            it("clamps a tempo below the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 70 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(86.4);
            });

            it("clamps a tempo above the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 140 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(93.6);
            });

            it("rounds away floating-point noise from the bounds", () => {
                const seed = TrackSeedFactory.build({ bpm: 1 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                // 90 * 0.96 is 86.39999999999999 in binary floating point
                expect(Number.isInteger(result * 100)).toBe(true);
            });

            it("uses the canonical tempo when the tolerance is zero", () => {
                const seed = TrackSeedFactory.build({ bpm: 120 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: { ...STATION, repitchTolerance: 0 },
                }).track.bpm;

                expect(result).toBe(90);
            });
        });
    });
});
