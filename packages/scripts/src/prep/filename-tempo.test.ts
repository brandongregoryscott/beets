import { describe, expect, it } from "vitest";
import { FilenameTempo } from "./filename-tempo.ts";

describe("FilenameTempo", () => {
    describe("parse", () => {
        it.each([
            ["Outgrowth 1 170bpm A minor_SketchCassette_017", 170],
            ["BA-1 1 180 BPM E Minor_SketchCassette", 180],
            ["TH7_Loop_Ascending_Emaj_78BPM", 78],
            ["TH7_Loop_Dizzy_Cmin_168BPM", 168],
            ["soul chop 92 bpm", 92],
            ["rhodes bpm 88 loop", 88],
            ["keys_105Bpm_Dmin", 105],
        ])("reads %s", (name, bpm) => {
            expect(FilenameTempo.parse(name)).toBe(bpm);
        });

        /** Numbers without "bpm" are not tempos. */
        it.each([
            ["loop_4_TapeFiasco-DUKEDrift-GhzLA2103B1_036"],
            ["Outgrowth 3 A minor_GrainsmithFX_001"],
            ["NOST - Closed Hi Hat 01"],
            ["ambientDog 1 @imagomeri"],
            ["bass-c2"],
            ["120"],
        ])("finds nothing in %s", (name) => {
            expect(FilenameTempo.parse(name)).toBeNull();
        });

        it("ignores a number that could not be a tempo", () => {
            expect(FilenameTempo.parse("loop 5bpm")).toBeNull();
            expect(FilenameTempo.parse("loop 999bpm")).toBeNull();
        });

        it("takes the first when a name carries two", () => {
            expect(FilenameTempo.parse("chop 90bpm from 180bpm break")).toBe(
                90
            );
        });
    });
});
