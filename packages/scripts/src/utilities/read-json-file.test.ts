import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, afterEach, expect, it } from "vitest";
import { recipeFixture } from "../test/recipe-fixture.ts";
import { readJsonFile } from "./read-json-file.ts";
import { validSampleLibrary } from "./validation/sample.ts";
import { validStation } from "./validation/station.ts";

const directories: string[] = [];

describe("readJsonFile", () => {
    afterEach(async () => {
        for (const path of directories.splice(0)) {
            await rm(path, { force: true, recursive: true });
        }
    });

    async function document(contents: string) {
        const root = await mkdtemp(join(tmpdir(), "read-json-test-"));

        directories.push(root);

        const path = join(root, "input.json");

        await writeFile(path, contents);

        return path;
    }

    it("returns a validated station document", async () => {
        const station = recipeFixture();

        await expect(
            readJsonFile(await document(JSON.stringify(station)), validStation)
        ).resolves.toEqual(station);
    });

    it("identifies malformed JSON by its source path", async () => {
        const path = await document("{broken");

        await expect(readJsonFile(path, validStation)).rejects.toMatchObject({
            cause: expect.any(SyntaxError),
            message: `Invalid JSON in ${path}`,
        });
    });

    it.each([null, [], { id: "test" }])(
        "rejects incomplete station shape %j",
        async (value) => {
            const path = await document(JSON.stringify(value));

            await expect(readJsonFile(path, validStation)).rejects.toThrow(
                `Invalid document shape in ${path}`
            );
        }
    );

    it("rejects invalid sample library entries", async () => {
        await expect(
            readJsonFile(await document('{"kick":{}}'), validSampleLibrary)
        ).rejects.toThrow("Invalid document shape");
    });

    it("preserves filesystem errors and their path", async () => {
        const path = `${await document("{}")}missing`;

        await expect(readJsonFile(path, validStation)).rejects.toMatchObject({
            code: "ENOENT",
            path,
        });
    });
});
