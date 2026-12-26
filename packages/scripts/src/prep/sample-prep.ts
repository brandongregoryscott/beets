/* eslint-disable max-lines */
import type { PreparedSample } from "@beets/common";
import { isEmpty, uniq } from "lodash-es";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { StationConfig } from "../types/station.ts";
import type { SampleLibrary, SampleOverride } from "./library.ts";
import type { SamplePreparationResult } from "./sample-prep-cache.ts";
import type { SourceFile } from "./source-tree.ts";
import { Ffmpeg } from "../audio/ffmpeg.ts";
import { Rubberband } from "../audio/rubberband.ts";
import { StationRecipe } from "../composition/station-recipe.ts";
import { BarFit } from "../dsp/bar-fit.ts";
import { Chroma } from "../dsp/chroma.ts";
import { Envelope } from "../dsp/envelope.ts";
import { Onsets } from "../dsp/onsets.ts";
import { readJsonFile } from "../utilities/read-json-file.ts";
import { AmbienceLevel } from "./ambience-level.ts";
import { FilenameKey } from "./filename-key.ts";
import { FilenameTempo } from "./filename-tempo.ts";
import { Library } from "./library.ts";
import { OutputPaths } from "./output-paths.ts";
import { RenderPlanner } from "./render-plan.ts";
import { SamplePrepCache, prepFingerprint } from "./sample-prep-cache.ts";
import { SampleRenderer } from "./sample-renderer.ts";
import { requireSampleSourceRoot } from "./sample-source-root.ts";
import { Slices } from "./slices.ts";
import { SourceTree } from "./source-tree.ts";

type PrepareSamplesOptions = {
    force: boolean;
    jobs: number;
    outputRoot: string;
    sourceRoot: string;
    verbose?: boolean;
};

type PrepareOptions = {
    file: SourceFile;
    outputRoot: string;
    override: SampleOverride;
    sourcePaths?: ReadonlyMap<string, string>;
    station: StationConfig;

    /** Scratch directory for the intermediate WAVs the stretch pass needs */
    workDir: string;
};

const ROOT = resolve(import.meta.dirname, "../..");

const STATIONS_ROOT = join(ROOT, "config/stations");

const OVERRIDES_PATH = join(ROOT, "config/overrides.json");

/** Below this the classifier is guessing, so say so rather than bury it. */
const REVIEW_THRESHOLD = 0.5;

/** Below 1 because filenames can be mislabelled. */
const NAMED_KEY_CONFIDENCE = 0.95;

class SamplePrep {
    /** Analyse one source file and render its canonical asset. */
    static async prepare(
        options: PrepareOptions
    ): Promise<SamplePreparationResult> {
        const {
            file: source,
            outputRoot,
            override,
            sourcePaths,
            station,
            workDir,
        } = options;
        const file = Library.resolveSource(source, override);
        const samples = await Ffmpeg.decode(file.path);
        const duration = samples.length / Ffmpeg.analysisRate;
        const onsets = Onsets.analyze(samples, Ffmpeg.analysisRate);
        const envelope = Envelope.describe(samples, Ffmpeg.analysisRate);

        const { type } = file;
        const classification = BarFit.classify({
            attackSeconds: envelope.attackSeconds,
            duration,
            onsetCount: onsets.onsets.length,
            periodicity: onsets.periodicity,
            // A tempo in the name fixes the bar count.
            sourceBpm: FilenameTempo.parse(file.id),
            sustainRatio: envelope.sustainRatio,
            targetBpm: station.bpm,
            type,
        });

        // A null bar override disables duration fitting.
        const bars = "bars" in override ? override.bars : classification.bars;
        const strategy = override.fitStrategy ?? classification.strategy;

        const isAmbience = type === "ambience";
        const targetDuration =
            bars == null ? null : bars * BarFit.barDuration(station.bpm);

        let gainDb: null | number = null;

        if ("gain" in override) {
            gainDb = override.gain ?? 0;
        } else if (isAmbience) {
            gainDb = AmbienceLevel.gainFor(await Ffmpeg.loudness(file.path));
        }

        const plan = RenderPlanner.build({
            duration,
            gainDb,
            loudnorm: !isAmbience && !("gain" in override),
            strategy,
            tailSeconds: envelope.tailSeconds,
            targetDuration,
        });

        const renderedDuration = await SampleRenderer.render({
            file,
            outputPath: join(outputRoot, `${file.id}.mp3`),
            plan,
            strategy,
            workDir,
        });

        // Loops and chop sources have a key. Pitched one-shots use a single note.
        const hasKey = type === "chop-source" || type === "loop";

        // Explicit overrides take precedence over filename tags and chroma estimates.
        const named = hasKey ? FilenameKey.parse(file.id) : null;
        const estimate = hasKey
            ? Chroma.estimateKey(samples, Ffmpeg.analysisRate)
            : { confidence: 0, key: null, mode: null };
        const analysed =
            estimate.confidence >= REVIEW_THRESHOLD
                ? estimate
                : { confidence: estimate.confidence, key: null, mode: null };
        const derivedKey =
            named == null
                ? analysed
                : { confidence: NAMED_KEY_CONFIDENCE, ...named };

        const key = {
            confidence: hasKeyOverride(override)
                ? 1
                : round(derivedKey.confidence),
            key: "key" in override ? (override.key ?? null) : derivedKey.key,
            mode:
                "mode" in override ? (override.mode ?? null) : derivedKey.mode,
        };

        const pitch =
            type === "one-shot"
                ? Chroma.dominantPitch(samples, Ffmpeg.analysisRate)
                : undefined;
        const scale = Slices.scaleFor({ duration, strategy, targetDuration });
        const slices =
            type === "chop-source"
                ? Slices.snap({
                      audibleSeconds: Slices.audibleSeconds({
                          duration,
                          rendered: renderedDuration,
                          scale,
                          tailSeconds: envelope.tailSeconds,
                      }),
                      bpm: station.bpm,
                      onsets: onsets.onsets,
                      scale,
                  })
                : undefined;

        const sample: PreparedSample = Library.annotate(
            {
                bars: bars ?? null,
                duration: precise(targetDuration ?? renderedDuration),
                file: `${file.id}.mp3`,
                fit: classification.label,
                fitConfidence: round(classification.confidence),
                fitStrategy: strategy,
                id: file.id,
                ...(file.bank == null ? {} : { bank: file.bank }),
                ...(file.group == null ? {} : { group: file.group }),
                ...(file.role == null ? {} : { role: file.role }),
                ...(gainDb == null || gainDb === 0 ? {} : { gain: gainDb }),
                key: key.key,
                keyConfidence: key.confidence,
                mode: key.mode,
                tags: [],
                type,
                ...(pitch == null ? {} : { pitch }),
                ...(slices == null ? {} : { slices }),
            },
            override
        );

        const variants = await SampleRenderer.renderVariants({
            file,
            outputRoot,
            plan,
            sample,
            sourcePaths,
            workDir,
        });

        return { review: reviewReasons(sample), sample, variants };
    }

    static async prepareSamples(options: PrepareSamplesOptions): Promise<void> {
        const {
            force,
            jobs,
            outputRoot,
            sourceRoot,
            verbose = false,
        } = options;

        await requireSampleSourceRoot(sourceRoot);

        const files = await SourceTree.discover(sourceRoot);

        if (isEmpty(files)) {
            console.log(`No audio found under ${sourceRoot}`);
            console.log(
                `Expected <station>/<${SourceTree.typeDirectories.join("|")}>/file.wav`
            );

            return;
        }

        const [ffmpegVersion, rubberbandVersion] = await Promise.all([
            Ffmpeg.require(),
            Rubberband.require(),
        ]);

        if (verbose) {
            console.log(ffmpegVersion);
            console.log(`rubberband ${rubberbandVersion}\n`);
        }

        const stations = await loadStations(files);
        const overrides = await Library.readOverrides(OVERRIDES_PATH);
        const pipeline = await prepFingerprint(resolve(ROOT, "../.."), [
            ffmpegVersion,
            rubberbandVersion,
        ]);
        const cache = await SamplePrepCache.open(outputRoot, pipeline, force);
        const derived: SampleLibrary = {};
        const flagged: string[] = [];
        const libraryPath = join(outputRoot, "library.json");
        const missingStations = new Set<string>();
        const sourcePaths = new Map<string, string>();
        const pending = files.flatMap((file) => {
            const station = stations.get(file.station);

            if (station == null) {
                missingStations.add(file.station);

                if (verbose) {
                    console.log(
                        `skip ${file.id} — no config/stations/${file.station}.json`
                    );
                }

                return [];
            }

            const output = OutputPaths.key(file.id);
            const claimed = sourcePaths.get(output);

            if (claimed != null) {
                throw new Error(
                    `${file.path} and ${claimed} both render to ` +
                        `"${file.id}.mp3" — rename one, or keep a single format`
                );
            }

            sourcePaths.set(output, file.path);

            return [{ file, station }];
        });
        let reusedCount = 0;
        let orphans: string[];

        await mkdir(outputRoot, { recursive: true });

        const workDir = await mkdtemp(
            join(dirname(outputRoot), "prep-samples-")
        );

        try {
            await runPrepJobs(pending, jobs, async ({ file, station }) => {
                const override = overrides[file.id] ?? {};
                const { prepared, reused } = await cache.reuseOrPrepare(
                    file,
                    station.bpm,
                    override,
                    async () => {
                        const scratch = await mkdtemp(join(workDir, "source-"));

                        try {
                            return await SamplePrep.prepare({
                                file,
                                outputRoot,
                                override,
                                sourcePaths,
                                station,
                                workDir: scratch,
                            });
                        } finally {
                            await rm(scratch, { force: true, recursive: true });
                        }
                    }
                );

                if (reused) {
                    reusedCount++;
                }

                derived[file.id] = prepared.sample;

                prepared.variants.forEach((variant) => {
                    if (reused) {
                        OutputPaths.requireFreeVariant(
                            file,
                            variant.id,
                            sourcePaths
                        );
                    }

                    derived[variant.id] = variant;
                });

                if (verbose) {
                    const note = !isEmpty(prepared.review)
                        ? "  <-- review"
                        : "";
                    const state = reused ? " (cached)" : "";

                    console.log(
                        `${file.id}: ${prepared.sample.fit}/${describeLength(prepared.sample)}${state}${note}`
                    );
                }

                prepared.review.forEach((reason) => {
                    flagged.push(`${file.id}: ${reason}`);
                });
            });

            orphans = await pruneOrphans(derived, files, outputRoot);
            await Library.write(libraryPath, derived);
            await cache.save(workDir);
        } finally {
            await rm(workDir, { force: true, recursive: true });
        }

        console.log(
            `${Object.keys(derived).length} samples -> ${relativeToRoot(libraryPath)} (${pending.length - reusedCount} sources rendered, ${reusedCount} cached)`
        );

        if (missingStations.size > 0) {
            console.log(
                `Skipped ${files.length - pending.length} sources with missing station configs: ${[...missingStations].join(", ")}`
            );
        }

        if (!isEmpty(orphans)) {
            const details = verbose ? `: ${orphans.join(", ")}` : "";

            console.log(
                `Removed ${orphans.length} orphaned render${orphans.length === 1 ? "" : "s"}${details}`
            );
        }

        if (isEmpty(flagged)) {
            return;
        }

        if (!verbose) {
            console.log(
                `${flagged.length} prep review findings. Run with --verbose for details and make corrections in ${relativeToRoot(OVERRIDES_PATH)}.`
            );

            return;
        }

        console.log(`\n${flagged.length} need your ear:`);

        flagged.forEach((entry) => {
            console.log(`  ${entry}`);
        });

        console.log(`\nCorrect them in ${relativeToRoot(OVERRIDES_PATH)}.`);
        console.log("Prep never writes that file, so re-running keeps them.");
    }

    /** Every rendered asset under a station, as manifest-relative paths. */
    static async walkRenders(
        directory: string,
        prefix: string
    ): Promise<string[]> {
        const entries = await readdir(directory, { withFileTypes: true }).catch(
            (error: unknown) => {
                if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                    return [];
                }

                throw error;
            }
        );
        const nested = await Promise.all(
            entries.map(async (entry) => {
                const relative = `${prefix}/${entry.name}`;

                if (entry.isDirectory()) {
                    return SamplePrep.walkRenders(
                        join(directory, entry.name),
                        relative
                    );
                }

                return /\.(mp3|opus)$/.test(entry.name) ? [relative] : [];
            })
        );

        return nested.flat();
    }
}

/** Stop taking jobs on failure, but wait for active renders before cleanup. */
async function runPrepJobs<T>(
    items: T[],
    jobs: number,
    process: (item: T) => Promise<void>
): Promise<void> {
    const pending = items.values();
    let failed = false;
    const workers = Array.from(
        { length: Math.min(jobs, items.length) },
        async () => {
            try {
                while (!failed) {
                    const next = pending.next();

                    if (next.done === true) {
                        return;
                    }

                    await process(next.value);
                }
            } catch (error) {
                failed = true;
                throw error;
            }
        }
    );
    const results = await Promise.allSettled(workers);
    const failure = results.find((result) => result.status === "rejected");

    if (failure != null) {
        throw failure.reason;
    }
}

/**
 * Deletes rendered assets whose source is gone. Never touches source audio or
 * uploads.
 */
async function pruneOrphans(
    derived: SampleLibrary,
    files: SourceFile[],
    outputRoot: string
): Promise<string[]> {
    const stations = new Set(files.map((file) => file.station));
    const expected = new Set(
        Object.values(derived).map((sample) => sample.file)
    );
    const removed: string[] = [];

    for (const station of stations) {
        // Recursive, because a render sits at the same path below the station
        // as its source does below samples-src
        const rendered = await SamplePrep.walkRenders(
            join(outputRoot, station),
            station
        );

        for (const relative of rendered) {
            if (expected.has(relative)) {
                continue;
            }

            await rm(join(outputRoot, relative), { force: true });
            removed.push(relative);
        }
    }

    return removed;
}

async function loadStations(
    files: SourceFile[]
): Promise<Map<string, StationConfig>> {
    const names = uniq(files.map((file) => file.station));
    const entries = await Promise.all(
        names.map(async (name) => {
            const path = join(STATIONS_ROOT, `${name}.json`);

            try {
                return [
                    [name, await readJsonFile(path, StationRecipe.parse)],
                ] as const;
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                    return [];
                }

                throw error;
            }
        })
    );

    return new Map(entries.flat() as [string, StationConfig][]);
}

function describeLength(sample: PreparedSample): string {
    const pitch = sample.pitch == null ? "" : ` ${sample.pitch}`;
    const gain = sample.gain == null ? "" : ` ${sample.gain.toFixed(1)}dB`;

    if (sample.bars == null) {
        return `${sample.duration.toFixed(2)}s${pitch}${gain}`;
    }

    return `${sample.bars} bars${pitch}${gain}`;
}

function relativeToRoot(path: string): string {
    return path.replace(`${ROOT}/`, "");
}

function hasKeyOverride(override: SampleOverride): boolean {
    return "key" in override || "mode" in override;
}

function reviewReasons(sample: PreparedSample): string[] {
    const reasons: string[] = [];

    if (sample.fitConfidence < REVIEW_THRESHOLD) {
        reasons.push(
            `fit ${sample.fit} at ${sample.fitConfidence} confidence — check the bar count`
        );
    }

    return reasons;
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

function precise(value: number): number {
    return Math.round(value * 1e6) / 1e6;
}

export { SamplePrep };
