import { PreparedSampleFactory } from "@beets/common/testing";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, afterEach, expect, it } from "vitest";
import type { SourceFile } from "./source-tree.ts";
import { Library } from "./library.ts";

const directories: string[] = [];

describe("Library", () => {
    afterEach(async () => {
        await Promise.all(
            directories
                .splice(0)
                .map((directory) =>
                    rm(directory, { force: true, recursive: true })
                )
        );
    });

    async function read(input: unknown) {
        const directory = await mkdtemp(join(tmpdir(), "prep-overrides-"));

        directories.push(directory);

        const path = join(directory, "overrides.json");

        await writeFile(path, JSON.stringify(input));

        return Library.readOverrides(path);
    }

    it.each(["id", "file", "duration", "variantOf", "keyConfidence"])(
        "rejects derived output field %s",
        async (field) => {
            const result = read({ "test/source": { [field]: 1 } });

            await expect(result).rejects.toThrow("unsupported override field");
        }
    );

    it("resolves the overridden type and folder metadata before rendering", () => {
        const source: SourceFile = {
            id: "test/source",
            path: "/source.wav",
            role: "kick",
            station: "test",
            type: "one-shot",
        };

        const resolved = Library.resolveSource(source, {
            group: "soul",
            type: "loop",
        });

        expect(resolved).toEqual({
            group: "soul",
            id: source.id,
            path: source.path,
            station: "test",
            type: "loop",
        });
        expect(source.role).toBe("kick");
    });

    it("accepts editable inputs and annotates without rewriting render timing", async () => {
        const overrides = await read({
            "test/source": {
                bars: 4,
                key: null,
                slices: [0, 0.5],
                tags: ["soul"],
            },
        });
        const rendered = PreparedSampleFactory.build({ bars: 4, duration: 1 });

        const annotated = Library.annotate(rendered, overrides["test/source"]);

        expect(annotated.duration).toBe(1);
        expect(annotated.id).toBe(rendered.id);
        expect(annotated.tags).toEqual(["soul"]);
    });

    it.each([
        { bars: -1 },
        { slices: [1, 0] },
        { type: "unknown" },
        { gain: "loud" },
    ])("rejects invalid input %j", async (override) => {
        const result = read({ source: override });

        await expect(result).rejects.toThrow("invalid override");
    });

    it("rejects slices outside the rendered asset", () => {
        const sample = PreparedSampleFactory.build({ duration: 1 });

        expect(() => Library.annotate(sample, { slices: [0, 1.5] })).toThrow(
            "outside rendered audio"
        );
    });
});
