import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
    requireSampleSourceRoot,
    sampleSourceRoot,
} from "./sample-source-root.ts";
import { SourceTree } from "./source-tree.ts";

let temporary: string | undefined;

describe("sampleSourceRoot and requireSampleSourceRoot", () => {
    afterEach(async () => {
        if (temporary == null) {
            return;
        }

        await rm(temporary, { force: true, recursive: true });
        temporary = undefined;
    });

    describe("sampleSourceRoot", () => {
        it.each(["", "   "])(
            "preserves the local default for %s",
            (configured) => {
                expect(
                    sampleSourceRoot("/repo/packages/scripts", configured)
                ).toBe("/repo/packages/scripts/samples-src");
            }
        );

        it("accepts an absolute external directory", () => {
            expect(
                sampleSourceRoot(
                    "/repo/packages/scripts",
                    "/audio/Source Library"
                )
            ).toBe("/audio/Source Library");
        });

        it("resolves relative paths from the scripts package, independent of cwd", () => {
            expect(
                sampleSourceRoot("/repo/packages/scripts", "../../audio")
            ).toBe("/repo/audio");
        });

        it("expands the home directory", () => {
            expect(
                sampleSourceRoot("/repo/packages/scripts", "~/Music/samples")
            ).toBe(join(homedir(), "Music/samples"));
        });

        it("preserves sample names after relocating source audio", () => {
            const relative = "boombap/drums/kit/kicks/kick.wav";
            const original = SourceTree.parsePath(
                "/repo/packages/scripts/samples-src",
                join("/repo/packages/scripts/samples-src", relative)
            );
            const moved = SourceTree.parsePath(
                "/audio",
                join("/audio", relative)
            );

            if (original == null || moved == null) {
                throw new Error("Expected a recognised source path");
            }

            expect(moved.id).toBe(original.id);
        });
    });

    describe("requireSampleSourceRoot", () => {
        it("accepts a source directory", async () => {
            temporary = await mkdtemp(join(tmpdir(), "sample-root-"));
            await expect(
                requireSampleSourceRoot(temporary)
            ).resolves.toBeUndefined();
        });

        it("reports a missing configured directory", async () => {
            temporary = await mkdtemp(join(tmpdir(), "sample-root-"));
            await expect(
                requireSampleSourceRoot(join(temporary, "missing"))
            ).rejects.toThrow("Set SAMPLES_SOURCE_DIR");
        });

        it("rejects a file used as a directory", async () => {
            temporary = await mkdtemp(join(tmpdir(), "sample-root-"));

            const file = join(temporary, "source.wav");

            await writeFile(file, "audio");
            await expect(requireSampleSourceRoot(file)).rejects.toThrow(
                "not a directory"
            );
        });
    });
});
