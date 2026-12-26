import { describe, expect, it } from "vitest";
import { FilenameKey } from "./filename-key.ts";

describe("FilenameKey", () => {
    describe("parse", () => {
        it.each([
            [
                "BA-1 1 180 BPM E Minor_SketchCassette-Cymatics_015",
                "E",
                "minor",
            ],
            ["Outgrowth 1 170bpm A minor_SketchCassette_017", "A", "minor"],
            ["Outgrowth 3 170 bpm A minor_GrainsmithFX_001", "A", "minor"],
            ["TH7_Loop_Ascending_Emaj_78BPM", "E", "major"],
            ["TH7_Loop_Dizzy_Cmin_168BPM", "C", "minor"],
            ["TH7_Loop_PianoDust_Ebmaj", "Eb", "major"],
            ["TH7_Loop_Slipping_Emin_110BPM", "E", "minor"],
            ["soul chop F# minor 92", "Gb", "minor"],
            ["rhodes_Am_90", "A", "minor"],
            ["Keys D Major loop", "D", "major"],
        ])("reads %s", (name, key, mode) => {
            expect(FilenameKey.parse(name)).toEqual({ key, mode });
        });

        /** A name listing a progression starts on its tonic. */
        it("takes the first key when a name lists several", () => {
            const result = FilenameKey.parse(
                "TH7_Loop_Foreshadow_Bbmin9 Amaj13 Abmaj-11_81BPM"
            );

            expect(result).toEqual({ key: "Bb", mode: "minor" });
        });

        it("spells sharps as flats, the way prep does", () => {
            expect(FilenameKey.parse("pad C#min")).toEqual({
                key: "Db",
                mode: "minor",
            });
        });

        it.each([
            ["NOST - Closed Hi Hat 01"],
            ["ambientDog 1 @imagomeri"],
            ["BA-1 1 180 BPM"],
            ["Outgrowth 3 GrainsmithFX_001"],
            ["kick_C_015"],
            ["Texture_Crushed_Metal"],
            ["SketchCassette-CymaticsChiliC"],
            ["bass-c2"],
        ])("finds nothing in %s", (name) => {
            expect(FilenameKey.parse(name)).toBeNull();
        });

        /** A bare note is not a key. */
        it("refuses a note with no quality after it", () => {
            expect(FilenameKey.parse("loop in E 90bpm")).toBeNull();
        });
    });
});
