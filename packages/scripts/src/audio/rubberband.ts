import { execFile } from "node:child_process";
import { promisify } from "node:util";

type StretchOptions = {
    /** Exact length the output should be, in seconds */
    durationSeconds: number;

    /** WAV in */
    input: string;

    /** WAV out */
    output: string;

    /** Semitones to shift the pitch, independent of duration. */
    semitones?: number;
};

const run = promisify(execFile);

const BINARY = process.env.RUBBERBAND_BIN ?? "rubberband";

/**
 * Time-stretching via the Rubber Band CLI, since Homebrew's ffmpeg omits
 * librubberband.
 */
class Rubberband {
    /**
     * Has no atempo fallback: mixing engines would make a library sound
     * inconsistent.
     */
    static async require(): Promise<string> {
        // rubberband prints its version banner on stderr, not stdout.
        try {
            const { stderr, stdout } = await run(BINARY, ["--version"]);

            return `${stdout.toString()}${stderr.toString()}`.trim();
        } catch (cause) {
            if ((cause as NodeJS.ErrnoException).code !== "ENOENT") {
                throw cause;
            }

            throw new Error(
                [
                    "rubberband not found.",
                    "",
                    "  brew install rubberband",
                    "",
                    "Set RUBBERBAND_BIN to point at a specific build.",
                ].join("\n"),
                { cause }
            );
        }
    }

    /** Stretches to an exact duration, optionally shifting pitch. */
    static async stretch(options: StretchOptions): Promise<void> {
        const { durationSeconds, input, output, semitones = 0 } = options;

        await run(BINARY, [
            // R3 is slower but better, and this runs offline.
            "--fine",
            "--quiet",
            "--duration",
            durationSeconds.toFixed(6),
            ...(semitones === 0 ? [] : ["--pitch", semitones.toFixed(3)]),
            input,
            output,
        ]);
    }
}

export { Rubberband };
