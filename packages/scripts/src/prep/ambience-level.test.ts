import { describe, expect, it } from "vitest";
import { AmbienceLevel } from "./ambience-level.ts";

describe("AmbienceLevel", () => {
    describe("gainFor", () => {
        it("turns down a bed louder than the target", () => {
            const gain = AmbienceLevel.gainFor({ lufs: -5.9, truePeak: -0.8 });

            expect(gain).toBe(-18.1);
        });

        it("leaves a bed quieter than the target alone", () => {
            const gain = AmbienceLevel.gainFor({ lufs: -39.9, truePeak: -7.5 });

            expect(gain).toBe(0);
        });

        it("never boosts, because a quiet bed is a decision", () => {
            // loudnorm is two-way, which is why ambience opts out of it: at a
            // musical target it would lift a vinyl noise floor into a roar.
            const gain = AmbienceLevel.gainFor({ lufs: -60, truePeak: -30 });

            expect(gain).toBe(0);
        });

        it("trims a clipped bed even when its loudness is fine", () => {
            const gain = AmbienceLevel.gainFor({ lufs: -21, truePeak: 0.7 });

            expect(gain).toBe(-3.7);
        });

        it("takes whichever of loudness and peak asks for more", () => {
            const gain = AmbienceLevel.gainFor({ lufs: -23.2, truePeak: -1 });

            expect(gain).toBe(-2);
        });

        it("leaves a bed too short to measure alone", () => {
            const gain = AmbienceLevel.gainFor({ lufs: null, truePeak: -0.5 });

            expect(gain).toBe(0);
        });
    });
});
