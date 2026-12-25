import { DrumRoles } from "@beets/common";
import { describe, expect, it } from "vitest";
import { DrumRoleUtils } from "./drum-role-utils.ts";

describe("DrumRoleUtils", () => {
    describe("fromFolder", () => {
        it("reads the obvious names", () => {
            const result = ["kick", "snare", "clap", "tom", "ride"].map(
                (folder) => DrumRoleUtils.fromFolder(folder)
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
                DrumRoleUtils.fromFolder(folder)
            );

            expect(result).toEqual([
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.Tom,
            ]);
        });

        it("distinguishes closed from open hats", () => {
            const closed = ["closed-hat", "Closed Hi Hat", "closed hh"].map(
                (folder) => DrumRoleUtils.fromFolder(folder)
            );
            const open = ["open-hat", "Open Hi Hat", "open hh"].map((folder) =>
                DrumRoleUtils.fromFolder(folder)
            );

            expect(closed.every((role) => role === DrumRoles.ClosedHat)).toBe(
                true
            );
            expect(open.every((role) => role === DrumRoles.OpenHat)).toBe(true);
        });

        it("treats a bare hat as closed, by convention", () => {
            const result = DrumRoleUtils.fromFolder("hats");

            expect(result).toBe(DrumRoles.ClosedHat);
        });

        it("understands common abbreviations", () => {
            const result = ["bd", "sd", "snr", "bassdrum"].map((folder) =>
                DrumRoleUtils.fromFolder(folder)
            );

            expect(result).toEqual([
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.Snare,
                DrumRoles.Kick,
            ]);
        });

        it("falls back to percussion rather than dropping a folder", () => {
            const result = DrumRoleUtils.fromFolder("weird-vendor-name");

            expect(result).toBe(DrumRoles.Percussion);
        });
    });
});
