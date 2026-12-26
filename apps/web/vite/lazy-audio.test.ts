import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { isBuiltin } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { lazyAudio } from "./lazy-audio.ts";

const directories: string[] = [];

describe("lazyAudio", () => {
    afterEach(async () => {
        await Promise.all(
            directories
                .splice(0)
                .map((directory) =>
                    rm(directory, { force: true, recursive: true })
                )
        );
    });

    describe("bundle boundaries", () => {
        it("bundles shared playback compilers without Tone or Node imports", async () => {
            const root = await fixture(
                'import { SongPlayback } from "@beets/common"; import { compileTrack } from "@beets/common"; globalThis.editorTools = { SongPlayback, compileTrack };'
            );

            const result = await bundle(root);

            expect(result).toBeDefined();
        });

        it("rejects Tone reached through a static import", async () => {
            const root = await fixture(
                'import { value } from "./audio.js"; document.body.textContent = value;'
            );

            const result = bundle(root);

            await expect(result).rejects.toThrow("Initial bundle includes");
        });

        it("allows Tone behind a dynamic import", async () => {
            const root = await fixture(
                'import("./audio.js").then(({ value }) => { document.body.textContent = value; });'
            );

            const result = await bundle(root);

            expect(result).toBeDefined();
        });

        it("rejects Producer reached through a static import", async () => {
            const root = await fixture(
                'import { value } from "./composition/producer.ts"; document.body.textContent = value;'
            );

            const result = bundle(root);

            await expect(result).rejects.toThrow("Offline generation included");
        });

        it("rejects Producer even behind a dynamic import", async () => {
            const root = await fixture(
                'import("./composition/producer.ts").then(({ value }) => { document.body.textContent = value; });'
            );

            const result = bundle(root);

            await expect(result).rejects.toThrow("Offline generation included");
        });
    });

    function bundle(root: string) {
        return build({
            build: { minify: false, write: false },
            configFile: false,
            logLevel: "silent",
            plugins: [
                lazyAudio(),
                {
                    enforce: "pre",
                    name: "reject-node-imports",
                    resolveId(id) {
                        if (isBuiltin(id)) {
                            throw new Error(
                                `Browser module imports Node builtin: ${id}`
                            );
                        }

                        return null;
                    },
                },
            ],
            resolve: {
                alias: {
                    "@beets/common": join(
                        import.meta.dirname,
                        "../../../packages/common/dist"
                    ),
                },
            },
            root,
        });
    }

    async function fixture(main: string): Promise<string> {
        const root = await realpath(
            await mkdtemp(join(tmpdir(), "beets-lazy-audio-"))
        );

        directories.push(root);
        await mkdir(join(root, "src/composition"), { recursive: true });
        await mkdir(join(root, "node_modules/tone"), { recursive: true });
        await Promise.all([
            writeFile(
                join(root, "index.html"),
                '<html><body><script type="module" src="/src/main.js"></script></body></html>'
            ),
            writeFile(join(root, "src/main.js"), main),
            writeFile(
                join(root, "src/audio.js"),
                'export { value } from "tone";'
            ),
            writeFile(
                join(root, "src/composition/producer.ts"),
                'export const value = "production";'
            ),
            writeFile(
                join(root, "node_modules/tone/package.json"),
                JSON.stringify({
                    main: "index.js",
                    name: "tone",
                    type: "module",
                })
            ),
            writeFile(
                join(root, "node_modules/tone/index.js"),
                'export const value = "audio";'
            ),
        ]);

        return root;
    }
});
