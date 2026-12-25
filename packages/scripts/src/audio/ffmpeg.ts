import { isEmpty, isObjectLike, isString } from "lodash-es";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

type ChannelLevel = {
    /** Highest single sample in the channel, dBFS */
    peak: number;

    /** Average level over the whole file, dBFS */
    rms: number;
};

type Loudness = {
    /** Integrated loudness over the whole file, LUFS; null when unmeasurable */
    lufs: null | number;

    /** Highest true peak, dBTP */
    truePeak: number;
};

type StereoOptions = {
    /** Input channel to copy into both sides */
    channel: number;

    /** Encoder to write with, normally the source's own codec */
    codec: string;

    input: string;
    output: string;
};

type StreamInfo = {
    channels: number;

    /** ffprobe's codec_name, which doubles as an encoder name for PCM */
    codec: string;
};

type RenderOptions = {
    bitrate?: string;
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

const RENDER_RATE = 48000;

const DECODE_BUFFER_BYTES = 1 << 28;

/** loudnorm prints its measurement as a JSON object on stderr. */
const MEASUREMENT = /\{[^{}]*\}/;

/**
 * loudnorm's result when every block was gated as silence; not a real level.
 */
const UNMEASURED_LUFS = -70;

/** Splits astats' report into one block per channel. */
const CHANNEL_HEADING = /Channel:\s*\d+/;

/** Stands in for astats' "-inf" on a silent channel. */
const SILENT_DB = -120;

/**
 * Wraps the ffmpeg and ffprobe binaries. Time-stretching lives in rubberband.ts
 * because Homebrew's ffmpeg omits librubberband.
 */
class Ffmpeg {
    /**
     * Per-channel levels. A two-channel file can still have a dead side, which
     * a channel count misses.
     */
    static async channelLevels(file: string): Promise<ChannelLevel[]> {
        // astats reports on stderr, alongside ffmpeg's own logging.
        const { stderr } = await run(binary, [
            "-hide_banner",
            "-nostats",
            "-i",
            file,
            "-af",
            "astats",
            "-f",
            "null",
            "-",
        ]);

        const [, ...blocks] = stderr.toString().split(CHANNEL_HEADING);

        return blocks.map((block) => ({
            // The last block runs on into astats' Overall summary, which
            // repeats these field names for the file as a whole.
            peak: decibels(block.split("Overall")[0], "Peak level dB:"),
            rms: decibels(block.split("Overall")[0], "RMS level dB:"),
        }));
    }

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

    /** Container duration in seconds, via ffprobe. */
    static async duration(file: string): Promise<number> {
        const { stdout } = await run("ffprobe", [
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=nw=1:nk=1",
            file,
        ]);

        return Number.parseFloat(stdout.toString().trim());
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

    /** Channel count and codec of a file's first audio stream. */
    static async probe(file: string): Promise<StreamInfo> {
        const { stdout } = await run("ffprobe", [
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name,channels",
            "-of",
            "default=nw=1:nk=1",
            file,
        ]);

        // ffprobe prints stream fields in its own order, not the requested
        // one: codec_name comes first regardless of how -show_entries reads.
        const [codec, channels] = stdout.toString().trim().split("\n");

        return { channels: Number.parseInt(channels, 10), codec };
    }

    static async render(options: RenderOptions): Promise<void> {
        await run(binary, Ffmpeg.renderArgs(options));
    }

    static renderArgs(options: RenderOptions): string[] {
        const { bitrate = "192k", filters, input, output } = options;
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
            bitrate,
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

    /**
     * Copies one input channel into both sides of a stereo file. Uses pan
     * rather than -ac 2, which may attenuate and cannot choose the channel.
     */
    static async toStereo(options: StereoOptions): Promise<void> {
        const { channel, codec, input, output } = options;

        await run(binary, [
            "-y",
            "-v",
            "error",
            "-i",
            input,
            "-af",
            `pan=stereo|c0=c${channel}|c1=c${channel}`,
            "-c:a",
            codec,
            // Keeps encoder metadata out of the WAV so builds match.
            ...BITEXACT,
            output,
        ]);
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

/** One "<field>: <value>" line out of an astats block. */
function decibels(block: string, field: string): number {
    const line = block.split("\n").find((entry) => entry.includes(field));
    const value = line?.split(field)[1]?.trim();

    if (value == null || isEmpty(value) || value.endsWith("inf")) {
        return SILENT_DB;
    }

    return Number.parseFloat(value);
}

export { Ffmpeg };
