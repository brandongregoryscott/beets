import { DrumRoles } from "@beets/common";
import { describe, expect, it } from "vitest";
import { SourceName } from "./source-name.ts";

describe("SourceName", () => {
    describe("drumRole", () => {
        it("reads the obvious names", () => {
            const result = ["kick", "snare", "clap", "tom", "ride"].map(
                (folder) => SourceName.drumRole(folder)
            );

            expect(result).toEqual([
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.Clap,
                DrumRoles.Tom,
                DrumRoles.Ride,
            ]);
        });

        it("ignores case and pluralisation", () => {
            const result = ["Kicks", "SNARES", "Toms"].map((folder) =>
                SourceName.drumRole(folder)
            );

            expect(result).toEqual([
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.Tom,
            ]);
        });

        it("distinguishes closed from open hats", () => {
            const closed = ["closed-hat", "Closed Hi Hat", "closed hh"].map(
                (folder) => SourceName.drumRole(folder)
            );
            const open = ["open-hat", "Open Hi Hat", "open hh"].map((folder) =>
                SourceName.drumRole(folder)
            );

            expect(closed.every((role) => role === DrumRoles.ClosedHat)).toBe(
                true
            );
            expect(open.every((role) => role === DrumRoles.OpenHat)).toBe(true);
        });

        it("treats a bare hat as closed, by convention", () => {
            const result = SourceName.drumRole("hats");

            expect(result).toBe(DrumRoles.ClosedHat);
        });

        it("understands common abbreviations", () => {
            const result = ["bd", "sd", "snr", "bassdrum"].map((folder) =>
                SourceName.drumRole(folder)
            );

            expect(result).toEqual([
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.Snare,
                DrumRoles.Kick,
            ]);
        });

        it("falls back to percussion rather than dropping a folder", () => {
            const result = SourceName.drumRole("weird-vendor-name");

            expect(result).toBe(DrumRoles.Percussion);
        });
    });

    describe("key", () => {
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
            expect(SourceName.key(name)).toEqual({ key, mode });
        });

        /** A name listing a progression starts on its tonic. */
        it("takes the first key when a name lists several", () => {
            const result = SourceName.key(
                "TH7_Loop_Foreshadow_Bbmin9 Amaj13 Abmaj-11_81BPM"
            );

            expect(result).toEqual({ key: "Bb", mode: "minor" });
        });

        it("spells sharps as flats, the way prep does", () => {
            expect(SourceName.key("pad C#min")).toEqual({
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
            expect(SourceName.key(name)).toBeNull();
        });

        /** A bare note is not a key. */
        it("refuses a note with no quality after it", () => {
            expect(SourceName.key("loop in E 90bpm")).toBeNull();
        });
    });

    describe("tempo", () => {
        it.each([
            ["Outgrowth 1 170bpm A minor_SketchCassette_017", 170],
            ["BA-1 1 180 BPM E Minor_SketchCassette", 180],
            ["TH7_Loop_Ascending_Emaj_78BPM", 78],
            ["TH7_Loop_Dizzy_Cmin_168BPM", 168],
            ["soul chop 92 bpm", 92],
            ["rhodes bpm 88 loop", 88],
            ["keys_105Bpm_Dmin", 105],
        ])("reads %s", (name, bpm) => {
            expect(SourceName.tempo(name)).toBe(bpm);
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
            expect(SourceName.tempo(name)).toBeNull();
        });

        it("ignores a number that could not be a tempo", () => {
            expect(SourceName.tempo("loop 5bpm")).toBeNull();
            expect(SourceName.tempo("loop 999bpm")).toBeNull();
        });

        it("takes the first when a name carries two", () => {
            expect(SourceName.tempo("chop 90bpm from 180bpm break")).toBe(90);
        });
    });
});
