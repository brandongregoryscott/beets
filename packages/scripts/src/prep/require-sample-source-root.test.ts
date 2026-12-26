import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { requireSampleSourceRoot } from "./sample-source-root.ts";

let temporary: string | undefined;

describe("requireSampleSourceRoot", () => {
    afterEach(async () => {
        if (temporary == null) {
            return;
        }

        await rm(temporary, { force: true, recursive: true });
        temporary = undefined;
    });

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
