import { isEmpty, isObjectLike, isString } from "lodash-es";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

type Loudness = {
    /** Integrated loudness over the whole file, LUFS; null when unmeasurable */
    lufs: null | number;

    /** Highest true peak, dBTP */
    truePeak: number;
};

type RenderOptions = {
    filters: string[];
    input: string;
    output: string;
};

const run = promisify(execFile);

const binary = process.env.FFMPEG_BIN ?? "ffmpeg";

/** Rate the analysis DSP runs at; rendered output uses 48kHz. */
const ANALYSIS_RATE = 44100;

/** Makes renders reproducible. */
const BITEXACT = ["-fflags", "+bitexact", "-flags:a", "+bitexact"];

const BITRATE = "192k";

const RENDER_RATE = 48000;

const DECODE_BUFFER_BYTES = 1 << 28;

/** loudnorm prints its measurement as a JSON object on stderr. */
const MEASUREMENT = /\{[^{}]*\}/;

/**
 * loudnorm's result when every block was gated as silence; not a real level.
 */
const UNMEASURED_LUFS = -70;

/**
 * Wraps the ffmpeg and ffprobe binaries. Time-stretching lives in rubberband.ts
 * because Homebrew's ffmpeg omits librubberband.
 */
class Ffmpeg {
    /** Decodes any input format to mono 32-bit float samples. */
    static async decode(
        file: string,
        sampleRate: number = ANALYSIS_RATE
    ): Promise<Float32Array> {
        const { stdout } = await run(
            binary,
            [
                "-v",
                "error",
                "-i",
                file,
                "-f",
                "f32le",
                "-ac",
                "1",
                "-ar",
                String(sampleRate),
                "-",
            ],
            { encoding: "buffer", maxBuffer: DECODE_BUFFER_BYTES }
        );

        return new Float32Array(
            stdout.buffer,
            stdout.byteOffset,
            Math.floor(stdout.length / 4)
        );
    }

    /** Integrated loudness and true peak, via loudnorm's analysis pass. */
    static async loudness(file: string): Promise<Loudness> {
        const { stderr } = await run(binary, [
            "-hide_banner",
            "-nostats",
            "-i",
            file,
            "-af",
            "loudnorm=print_format=json",
            "-f",
            "null",
            "-",
        ]);

        const measurement = MEASUREMENT.exec(stderr.toString());

        if (measurement == null) {
            return { lufs: null, truePeak: 0 };
        }

        let parsed: unknown;

        try {
            parsed = JSON.parse(measurement[0]);
        } catch (cause) {
            throw new Error(`Invalid loudness measurement for ${file}`, {
                cause,
            });
        }

        if (
            parsed == null ||
            typeof parsed !== "object" ||
            !("input_i" in parsed) ||
            !(isString(parsed.input_i) && !isObjectLike(parsed.input_i)) ||
            !("input_tp" in parsed) ||
            !(isString(parsed.input_tp) && !isObjectLike(parsed.input_tp))
        ) {
            throw new Error(`Invalid loudness measurement for ${file}`);
        }

        const lufs = Number.parseFloat(parsed.input_i);
        const truePeak = Number.parseFloat(parsed.input_tp);

        return {
            // Integrated loudness needs a few seconds of audio to mean
            // anything; below that loudnorm returns its silence floor.
            lufs: Number.isFinite(lufs) && lufs > UNMEASURED_LUFS ? lufs : null,
            truePeak: Number.isFinite(truePeak) ? truePeak : 0,
        };
    }

    static async render(options: RenderOptions): Promise<void> {
        await run(binary, Ffmpeg.renderArgs(options));
    }

    static renderArgs(options: RenderOptions): string[] {
        const { filters, input, output } = options;
        const filterArgs = !isEmpty(filters) ? ["-af", filters.join(",")] : [];

        return [
            "-y",
            "-v",
            "error",
            "-i",
            input,
            ...filterArgs,
            "-c:a",
            "libmp3lame",
            "-b:a",
            BITRATE,
            "-ar",
            String(RENDER_RATE),
            "-write_xing",
            "1",
            ...BITEXACT,
            output,
        ];
    }

    static async require(): Promise<string> {
        try {
            const { stdout } = await run(binary, ["-hide_banner", "-version"]);

            return stdout.toString().split("\n")[0];
        } catch (cause) {
            if ((cause as NodeJS.ErrnoException).code !== "ENOENT") {
                throw cause;
            }

            throw new Error(
                [
                    "ffmpeg not found.",
                    "",
                    "  brew install ffmpeg",
                    "",
                    "Set FFMPEG_BIN to point at a specific build.",
                ].join("\n"),
                { cause }
            );
        }
    }

    /** Decodes to a WAV at the render rate, for the rubberband stage. */
    static async toWav(input: string, output: string): Promise<void> {
        await run(binary, [
            "-y",
            "-v",
            "error",
            "-i",
            input,
            "-ar",
            String(RENDER_RATE),
            "-c:a",
            "pcm_s16le",
            output,
        ]);
    }

    static get analysisRate(): number {
        return ANALYSIS_RATE;
    }

    static get renderRate(): number {
        return RENDER_RATE;
    }
}

export { Ffmpeg };
