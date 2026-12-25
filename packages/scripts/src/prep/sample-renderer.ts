import type { FitStrategy, PreparedSample } from "@beets/common";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { RenderPlan } from "./render-plan.ts";
import type { SourceFile } from "./source-tree.ts";
import { Ffmpeg } from "../audio/ffmpeg.ts";
import { Rubberband } from "../audio/rubberband.ts";
import { OutputPaths } from "./output-paths.ts";
import { Transpose } from "./transpose.ts";

type RenderSampleOptions = {
    file: SourceFile;
    outputPath: string;
    plan: RenderPlan;
    strategy: FitStrategy;
    workDir: string;
};

type RenderVariantsOptions = {
    file: SourceFile;
    outputRoot: string;
    plan: RenderPlan;
    sample: PreparedSample;
    sourcePaths?: ReadonlyMap<string, string>;
    workDir: string;
};

type RenderAssetOptions = {
    input: string;
    output: string;
    plan: RenderPlan;
};

const LOOP_VARIANT_RANGE = 2;

const LENGTH_TOLERANCE_SECONDS = 0.001;

class SampleRenderer {
    static async render(options: RenderSampleOptions): Promise<number> {
        const { outputPath, plan } = options;
        const input = await stretchIfNeeded(options);

        return renderAsset({ input, output: outputPath, plan });
    }

    /**
     * Pre-render pitched variants at the same bar length so playback can select
     * an exact key match without shortening or stretching the loop.
     */
    static async renderVariants(
        options: RenderVariantsOptions
    ): Promise<PreparedSample[]> {
        const { file, outputRoot, plan, sample, sourcePaths, workDir } =
            options;

        const { targetDuration } = plan;
        const { key } = sample;

        if (file.type !== "loop" || key == null || targetDuration == null) {
            return [];
        }

        const decoded = join(
            workDir,
            `${file.id.replaceAll("/", "-")}-src.wav`
        );

        await Ffmpeg.toWav(file.path, decoded);

        const offsets = Array.from(
            { length: LOOP_VARIANT_RANGE * 2 + 1 },
            (_unused, index) => index - LOOP_VARIANT_RANGE
        ).filter((semitones) => semitones !== 0);

        const variants: PreparedSample[] = [];

        for (const semitones of offsets) {
            const shiftedKey = Transpose.shift(key, semitones);

            if (shiftedKey == null) {
                continue;
            }

            const id = `${file.id}~${semitones}`;

            OutputPaths.requireFreeVariant(file, id, sourcePaths);

            const shifted = join(workDir, `${id.replaceAll("/", "-")}.wav`);

            await Rubberband.stretch({
                durationSeconds: targetDuration,
                input: decoded,
                output: shifted,
                semitones,
            });

            await renderAsset({
                input: shifted,
                output: join(outputRoot, `${id}.mp3`),
                plan,
            });

            variants.push({
                ...sample,
                file: `${id}.mp3`,
                id,
                key: shiftedKey,
                semitones,
                variantOf: sample.id,
            });
        }

        return variants;
    }
}

async function renderAsset(options: RenderAssetOptions): Promise<number> {
    const { input, output, plan } = options;

    await mkdir(dirname(output), { recursive: true });
    await Ffmpeg.render({ filters: plan.filters, input, output });

    const { targetDuration } = plan;
    const rendered = await Ffmpeg.decode(output, Ffmpeg.renderRate);
    const actual = rendered.length / Ffmpeg.renderRate;

    if (
        targetDuration != null &&
        Math.abs(actual - targetDuration) > LENGTH_TOLERANCE_SECONDS
    ) {
        throw new Error(
            `${output}: rendered ${actual.toFixed(6)}s but asked for ` +
                `${targetDuration.toFixed(6)}s`
        );
    }

    return actual;
}

async function stretchIfNeeded(options: RenderSampleOptions): Promise<string> {
    const { file, plan, strategy, workDir } = options;
    const { targetDuration } = plan;

    if (strategy !== "stretch" || targetDuration == null) {
        return file.path;
    }

    const stem = file.id.replaceAll("/", "-");
    const decoded = join(workDir, `${stem}.wav`);
    const stretched = join(workDir, `${stem}-stretched.wav`);

    await Ffmpeg.toWav(file.path, decoded);
    await Rubberband.stretch({
        durationSeconds: targetDuration,
        input: decoded,
        output: stretched,
    });

    return stretched;
}

export { SampleRenderer };
