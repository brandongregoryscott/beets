import type { PreparedSample } from "@beets/common";
import { sortBy } from "lodash-es";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { glob, readFile, rename, stat, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { SampleOverride } from "./library.ts";
import type { SourceFile } from "./source-tree.ts";

type SamplePreparationResult = {
    review: string[];
    sample: PreparedSample;
    variants: PreparedSample[];
};

type OutputStamp = {
    bytes: number;
    modified: number;
};

type Entry = {
    fingerprint: string;
    outputs: OutputStamp[];
    prepared: SamplePreparationResult;
};

class SamplePrepCache {
    readonly #next = new Map<string, Entry>();

    readonly #pipeline: string;

    readonly #previous: Record<string, Entry>;

    readonly #root: string;

    constructor(
        root: string,
        pipeline: string,
        previous: Record<string, Entry>
    ) {
        this.#root = root;
        this.#pipeline = pipeline;
        this.#previous = previous;
    }

    static async open(
        root: string,
        pipeline: string,
        force: boolean
    ): Promise<SamplePrepCache> {
        const previous = force ? {} : await readEntries(root, pipeline);

        return new SamplePrepCache(root, pipeline, previous);
    }

    async reuseOrPrepare(
        file: SourceFile,
        bpm: number,
        override: SampleOverride,
        prepare: () => Promise<SamplePreparationResult>
    ): Promise<{ prepared: SamplePreparationResult; reused: boolean }> {
        const { bank, group, id, path, role, type } = file;
        const fingerprint = hash([
            await hashFile(path),
            extname(path),
            id,
            bank,
            group,
            role,
            type,
            bpm,
            sortBy(Object.entries(override), ([key]) => key),
        ]);
        const cached = Object.hasOwn(this.#previous, id)
            ? this.#previous[id]
            : undefined;

        if (cached?.fingerprint === fingerprint) {
            const current = await this.#outputs(cached.prepared);

            if (
                current.every(
                    (output, index) =>
                        output != null &&
                        output.bytes === cached.outputs[index]?.bytes &&
                        output.modified === cached.outputs[index].modified
                )
            ) {
                this.#next.set(id, cached);

                return { prepared: cached.prepared, reused: true };
            }
        }

        const prepared = await prepare();
        const outputs = await this.#outputs(prepared);

        if (outputs.every((output) => output != null)) {
            this.#next.set(id, { fingerprint, outputs, prepared });
        }

        return { prepared, reused: false };
    }

    async save(workDir: string): Promise<void> {
        const scratch = join(workDir, "prep-cache.json");

        await writeFile(
            scratch,
            JSON.stringify({
                entries: Object.fromEntries(this.#next),
                pipeline: this.#pipeline,
            })
        );
        await rename(scratch, join(this.#root, ".prep-cache.json"));
    }

    #outputs(
        prepared: SamplePreparationResult
    ): Promise<(null | OutputStamp)[]> {
        return Promise.all(
            [prepared.sample, ...prepared.variants].map(async ({ file }) => {
                const output = await stat(join(this.#root, file)).catch(
                    (error: unknown) => {
                        if (
                            error instanceof Error &&
                            "code" in error &&
                            error.code === "ENOENT"
                        ) {
                            return null;
                        }

                        throw error;
                    }
                );

                return output?.isFile() === true && output.size > 0
                    ? { bytes: output.size, modified: output.mtimeMs }
                    : null;
            })
        );
    }
}

async function prepFingerprint(root: string, tools: string[]): Promise<string> {
    const paths: string[] = [];

    for await (const path of glob(
        [
            "packages/common/src/playback/drum-role.ts",
            "packages/scripts/src/{audio,dsp,prep}/**/*.ts",
        ],
        { cwd: root, exclude: ["**/*.test.ts"] }
    )) {
        paths.push(path);
    }

    const code = await Promise.all(
        sortBy(paths).map(async (path) => [
            path,
            await hashFile(join(root, path)),
        ])
    );

    return hash([code, tools]);
}

async function readEntries(
    root: string,
    pipeline: string
): Promise<Record<string, Entry>> {
    try {
        const saved = JSON.parse(
            await readFile(join(root, ".prep-cache.json"), "utf8")
        ) as { entries?: Record<string, Entry>; pipeline?: string } | null;

        return saved?.pipeline === pipeline ? (saved.entries ?? {}) : {};
    } catch (error) {
        if (
            error instanceof SyntaxError ||
            (error instanceof Error &&
                "code" in error &&
                error.code === "ENOENT")
        ) {
            return {};
        }

        throw error;
    }
}

async function hashFile(path: string): Promise<string> {
    const digest = createHash("sha256");

    for await (const chunk of createReadStream(path)) {
        digest.update(chunk as Uint8Array);
    }

    return digest.digest("hex");
}

function hash(value: unknown): string {
    return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export { prepFingerprint, SamplePrepCache };
export type { SamplePreparationResult };
