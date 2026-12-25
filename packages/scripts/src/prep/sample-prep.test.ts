import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, afterEach, expect, it, vi } from "vitest";
import type { Ffmpeg } from "../audio/ffmpeg.ts";
import { prepFingerprint } from "./sample-prep-cache.ts";
import { SamplePrep } from "./sample-prep.ts";

const mocks = vi.hoisted(() => ({
    render: vi.fn<typeof Ffmpeg.render>(async ({ output }) => {
        await writeFile(output, "rendered audio");
    }),
    stretch: vi.fn(async () => undefined),
}));

vi.mock("../audio/ffmpeg.ts", () => ({
    Ffmpeg: {
        analysisRate: 8000,
        decode: async (path: string, rate = 8000) => {
            const isLoop = path.includes("rhodes C major");
            const samples = new Float32Array(
                Math.round(rate * (isLoop || path.endsWith(".mp3") ? 8 / 3 : 4))
            );

            return isLoop
                ? samples.map(
                      (_sample, index) =>
                          0.25 *
                          Math.sin((2 * Math.PI * 261.626 * index) / rate)
                  )
                : samples;
        },
        loudness: async () => -40,
        render: mocks.render,
        renderRate: 48000,
        require: async () => "test ffmpeg",
        toWav: async () => undefined,
    },
}));

vi.mock("../audio/rubberband.ts", () => ({
    Rubberband: {
        require: async () => "test rubberband",
        stretch: mocks.stretch,
    },
}));

const directories: string[] = [];

describe("Sample preparation", () => {
    afterEach(async () => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
        await Promise.all(
            directories
                .splice(0)
                .map((path) => rm(path, { force: true, recursive: true }))
        );
    });

    describe("prepFingerprint", () => {
        it("ignores lockfile changes but invalidates the pipeline when prep code or tools change", async () => {
            const directory = await mkdtemp(
                join(tmpdir(), "prep-fingerprint-")
            );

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

    describe(".SamplePrep.", () => {
        it("treats only a missing rendered directory as empty", async () => {
            const directory = await mkdtemp(join(tmpdir(), "prep-walk-test-"));

            directories.push(directory);
            await expect(
                SamplePrep.walkRenders(join(directory, "absent"), "test")
            ).resolves.toEqual([]);

            const file = join(directory, "file");

            await writeFile(file, "not a directory");
            await expect(
                SamplePrep.walkRenders(file, "test")
            ).rejects.toMatchObject({
                code: "ENOTDIR",
            });
        });
    });

    describe(".prepareSamples", () => {
        it("prepares a new chop without rerendering the existing loop or losing its variants", async () => {
            const directory = await mkdtemp(join(tmpdir(), "prep-cache-test-"));

            directories.push(directory);

            const sourceRoot = join(directory, "source");
            const outputRoot = join(directory, "output");
            const loop = "boombap/loops/rhodes C major 90bpm";
            const chop = "boombap/chops/piano";
            const options = { force: false, jobs: 2, outputRoot, sourceRoot };
            const log = vi
                .spyOn(console, "log")
                .mockImplementation(() => undefined);

            await mkdir(join(sourceRoot, "boombap/loops"), { recursive: true });
            await writeFile(join(sourceRoot, `${loop}.wav`), "loop source");
            await SamplePrep.prepareSamples(options);
            expect(mocks.render).toHaveBeenCalledTimes(5);
            mocks.render.mockClear();
            log.mockClear();

            await mkdir(join(sourceRoot, "boombap/chops"));
            await writeFile(join(sourceRoot, `${chop}.wav`), "chop source");
            await SamplePrep.prepareSamples(options);
            expect(mocks.render).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    output: join(outputRoot, `${chop}.mp3`),
                })
            );
            expect(log).toHaveBeenCalledWith(
                expect.stringContaining("1 sources rendered, 1 cached")
            );
            expect(log).toHaveBeenCalledTimes(1);

            const library = JSON.parse(
                await readFile(join(outputRoot, "library.json"), "utf8")
            ) as Record<string, unknown>;

            expect(Object.keys(library)).toHaveLength(6);
            expect(library[`${loop}~-1`]).toMatchObject({ variantOf: loop });
            expect(library[chop]).toMatchObject({ type: "chop-source" });
            mocks.render.mockClear();
            log.mockClear();

            await SamplePrep.prepareSamples({ ...options, verbose: true });
            expect(mocks.render).not.toHaveBeenCalled();
            expect(log).toHaveBeenCalledWith(
                expect.stringMatching(/rhodes C major 90bpm: .* \(cached\)$/)
            );

            await rm(join(outputRoot, `${loop}~-1.mp3`));
            await SamplePrep.prepareSamples(options);
            expect(mocks.render).toHaveBeenCalledTimes(5);
            mocks.render.mockClear();

            await writeFile(join(sourceRoot, `${chop}.wav`), "new chop audio");
            await SamplePrep.prepareSamples(options);
            expect(mocks.render).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    output: join(outputRoot, `${chop}.mp3`),
                })
            );
            mocks.render.mockClear();

            await SamplePrep.prepareSamples({ ...options, force: true });
            expect(mocks.render).toHaveBeenCalledTimes(6);
        });

        it("renders independent sources concurrently up to the job limit", async () => {
            const directory = await mkdtemp(join(tmpdir(), "prep-jobs-test-"));

            directories.push(directory);

            const sourceRoot = join(directory, "source");
            const outputRoot = join(directory, "output");
            const kicks = join(sourceRoot, "boombap/drums/kick");
            const render = mocks.render.getMockImplementation();
            let running = 0;
            let peak = 0;

            await mkdir(kicks, { recursive: true });
            await Promise.all(
                ["a", "b", "c"].map((name) =>
                    writeFile(join(kicks, `${name}.wav`), "kick source")
                )
            );

            const overlap: typeof Ffmpeg.render = async (options) => {
                running++;
                peak = Math.max(peak, running);

                try {
                    await vi.waitFor(() =>
                        expect(peak).toBeGreaterThanOrEqual(2)
                    );
                    await render?.(options);
                } finally {
                    running--;
                }
            };

            mocks.render
                .mockImplementationOnce(overlap)
                .mockImplementationOnce(overlap)
                .mockImplementationOnce(overlap);
            await SamplePrep.prepareSamples({
                force: false,
                jobs: 2,
                outputRoot,
                sourceRoot,
            });

            expect(mocks.render).toHaveBeenCalledTimes(3);
            expect(peak).toBe(2);
        });
    });

    describe("prepare", () => {
        it.each(["loop", "chop-source"] as const)(
            "uses the effective type for render and variants from %s",
            async (original) => {
                const workDir = await mkdtemp(
                    join(tmpdir(), "prep-override-render-")
                );

                directories.push(workDir);

                const stationId = `architecture-prep-${workDir.split("-").at(-1)}`;
                const output = join(
                    import.meta.dirname,
                    "../../tmp/samples",
                    stationId
                );

                directories.push(output);
                await mkdir(output, { recursive: true });

                const type = original === "loop" ? "chop-source" : "loop";

                const result = await SamplePrep.prepare({
                    file: {
                        id: `${stationId}/source`,
                        path: join(workDir, "source.wav"),
                        station: stationId,
                        type: original,
                    },
                    outputRoot: join(import.meta.dirname, "../../tmp/samples"),
                    override: {
                        bars: 1,
                        gain: -5,
                        key: "C",
                        mode: "major",
                        type,
                    },
                    station: {
                        arrangement: {
                            intro: 0,
                            measures: { max: 4, min: 4 },
                            outro: 0,
                        },
                        bpm: 90,
                        fadeOutDuration: 1,
                        id: stationId,
                        layers: {},
                        name: "Test",
                        repitchTolerance: 0,
                    },
                    workDir,
                });

                expect(result.sample.type).toBe(type);
                expect(result.sample.bars).toBe(1);
                expect(result.sample.duration).toBeCloseTo(8 / 3);
                expect(result.sample.gain).toBe(-5);
                expect(result.variants).toHaveLength(type === "loop" ? 4 : 0);
                expect(mocks.render).toHaveBeenCalledWith(
                    expect.objectContaining({
                        filters: expect.arrayContaining(["volume=-5.0dB"]),
                    })
                );
            }
        );
    });
});
