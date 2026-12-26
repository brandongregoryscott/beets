import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, afterEach, expect, it } from "vitest";
import { prepFingerprint } from "./sample-prep-cache.ts";

const directories: string[] = [];

describe("prepFingerprint", () => {
    afterEach(async () => {
        await Promise.all(
            directories
                .splice(0)
                .map((path) => rm(path, { force: true, recursive: true }))
        );
    });

    it("ignores lockfile changes but invalidates the pipeline when prep code or tools change", async () => {
        const directory = await mkdtemp(join(tmpdir(), "prep-fingerprint-"));

        directories.push(directory);

        const prep = join(
            directory,
            "packages/scripts/src/prep/prep-samples.ts"
        );
        const lockfile = join(directory, "package-lock.json");
        const tools = ["ffmpeg 1", "rubberband 1"];

        await mkdir(join(directory, "packages/scripts/src/prep"), {
            recursive: true,
        });
        await writeFile(prep, "export const bitrate = 192;");
        await writeFile(
            lockfile,
            '{"packages":{"node_modules/lint":{"version":"1.0.0"}}}'
        );

        const fingerprint = await prepFingerprint(directory, tools);

        await writeFile(
            lockfile,
            '{"packages":{"node_modules/lint":{"version":"1.0.1"}}}'
        );
        await expect(prepFingerprint(directory, tools)).resolves.toBe(
            fingerprint
        );
        await expect(
            prepFingerprint(directory, ["ffmpeg 2", "rubberband 1"])
        ).resolves.not.toBe(fingerprint);

        await writeFile(prep, "export const bitrate = 256;");
        await expect(prepFingerprint(directory, tools)).resolves.not.toBe(
            fingerprint
        );
    });
});
