import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SourceTree } from "./source-tree.ts";

const ROOT = "/repo/packages/scripts/samples-src";

describe("SourceTree", () => {
    it("rejects unreadable source trees before preparation can prune assets", async () => {
        const directory = await mkdtemp(join(tmpdir(), "source-tree-test-"));

        try {
            await expect(
                SourceTree.discover(join(directory, "absent"))
            ).rejects.toMatchObject({ code: "ENOENT" });

            const file = join(directory, "file");

            await writeFile(file, "not a directory");
            await expect(SourceTree.discover(file)).rejects.toMatchObject({
                code: "ENOTDIR",
            });
        } finally {
            await rm(directory, { force: true, recursive: true });
        }
    });

    describe("parsePath", () => {
        it("reads station, type and id from the layout", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/loops/soul-break-04.wav`
            );

            expect(result).toEqual({
                id: "boombap/loops/soul-break-04",
                path: `${ROOT}/boombap/loops/soul-break-04.wav`,
                station: "boombap",
                type: "loop",
            });
        });

        it("maps each type directory to its sample type", () => {
            const result = [
                "ambience/vinyl-01.wav",
                "chops/soul-04.wav",
                "drums/boombap-01/kick-01.wav",
                "loops/rhodes-warm-01.wav",
                "one-shots/stab-01.wav",
            ].map(
                (suffix) =>
                    SourceTree.parsePath(ROOT, `${ROOT}/lofi/${suffix}`)?.type
            );

            expect(result).toEqual([
                "ambience",
                "chop-source",
                "one-shot",
                "loop",
                "one-shot",
            ]);
        });

        it("reads a two-deep drums path as a role, not a bank", () => {
            // A folder of loose files under drums/ is read as a role.
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/drums/boombap-01/kick-01.wav`
            );

            expect(result?.id).toBe("boombap/drums/boombap-01/kick-01");
            expect(result?.role).toBe("percussion");
            expect(result?.bank).toBeUndefined();
        });

        it("skips an unrecognised type directory rather than guessing", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/misc/whatever.wav`
            );

            expect(result).toBeNull();
        });

        it("keeps ids unique across stations", () => {
            const boombap = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/loops/drums-4bar-01.wav`
            );
            const lofi = SourceTree.parsePath(
                ROOT,
                `${ROOT}/lofi/loops/drums-4bar-01.wav`
            );

            expect(boombap?.id).not.toBe(lofi?.id);
        });

        it("keeps the original filename, so ids cross-reference the pack", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/lofi/drums/NOST - Closed Hi Hat 01.wav`
            );

            expect(result?.id).toBe("lofi/drums/NOST - Closed Hi Hat 01");
        });

        it("keeps underscores and capitals", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/lofi/drums/SA_CHK_kick_one_shot_Bounce.wav`
            );

            expect(result?.id).toBe("lofi/drums/SA_CHK_kick_one_shot_Bounce");
        });

        it("leaves characters that serve fine in a URL alone", () => {
            // Measured: spaces, brackets, ampersands and accents all work
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/lofi/drums/Snare (dry) [v2] & more.wav`
            );

            expect(result?.id).toBe("lofi/drums/Snare (dry) [v2] & more");
        });

        it("replaces only the characters that break a URL", () => {
            // "#" truncates the path into a fragment; "%" starts an escape
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/lofi/drums/Kick #3 50% wet.wav`
            );

            expect(result?.id).toBe("lofi/drums/Kick -3 50- wet");
        });

        it("lets the same filename live in more than one type folder", () => {
            // A break belongs in both: whole in loops/, sliced in chops/
            const loop = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/loops/soul/break-04.wav`
            );
            const chop = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/chops/soul/break-04.wav`
            );

            expect(loop?.id).toBe("boombap/loops/soul/break-04");
            expect(chop?.id).toBe("boombap/chops/soul/break-04");
        });

        it("takes a group from an ambience folder too", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/ambience/vinyl/crackle-01.wav`
            );

            expect(result?.group).toBe("vinyl");
            expect(result?.type).toBe("ambience");
        });

        it("lets the same filename live in two role folders", () => {
            const kick = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/drums/kicks/01.wav`
            );
            const snare = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/drums/snares/01.wav`
            );

            expect(kick?.id).not.toBe(snare?.id);
        });

        it("keeps the folder a sample came from in its id", () => {
            const result = SourceTree.parsePath(
                ROOT,
                `${ROOT}/boombap/drums/vinyl-kit/kicks/01.wav`
            );

            expect(result?.id).toBe("boombap/drums/vinyl-kit/kicks/01");
            expect(result?.bank).toBe("vinyl-kit");
        });

        it("skips a file that is not inside a type directory", () => {
            const result = SourceTree.parsePath(ROOT, `${ROOT}/boombap/x.wav`);

            expect(result).toBeNull();
        });
    });
});
