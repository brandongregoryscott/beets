import { Args, Command, Flags } from "@oclif/core";
import { isEmpty, sortBy } from "lodash-es";
import { readdir, rename, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { Ffmpeg } from "./audio/ffmpeg.ts";
import {
    requireSampleSourceRoot,
    sampleSourceRoot,
} from "./prep/sample-source-root.ts";
import { SourceTree } from "./prep/source-tree.ts";

type Candidate = {
    channels: number;
    codec: string;

    /** How far the quiet channel sits below the loud one, in dB */
    imbalance: number;

    /** Channel to copy into both sides, or null when the file is fine */
    liveChannel: null | number;

    path: string;
};

const ROOT = resolve(import.meta.dirname, "..");

const SOURCE_ROOT = sampleSourceRoot(ROOT);

const MONO = 1;

const STEREO = 2;

/** Level gap, in dB, beyond which a stereo file counts as one-sided. */
const DEAD_CHANNEL_DB = 20;

/**
 * Widens effectively-mono sources under samples-src to stereo, in place.
 * Includes two-channel files with a dead side. Without arguments it only
 * reports.
 */
class FixMono extends Command {
    static override args = {
        path: Args.string({
            description:
                "Audio file or directory (repeat to convert multiple paths)",
        }),
    };

    static override description =
        "Survey source audio or convert effectively mono files to stereo in place.";

    static override flags = {
        "dry-run": Flags.boolean({
            description: "Report proposed conversions",
        }),
    };

    static override strict = false;

    async run(): Promise<void> {
        const { flags, raw } = await this.parse(FixMono);
        const paths = raw.flatMap((token) =>
            token.type === "arg" ? [token.input] : []
        );
        const dryRun = flags["dry-run"];

        await Ffmpeg.require();

        if (isEmpty(paths)) {
            await survey();

            return;
        }

        const files = (await Promise.all(paths.map(collect))).flat();

        if (isEmpty(files)) {
            console.log("No audio files found in the given paths.");

            return;
        }

        const candidates = await describe(files);
        const fixable = candidates.filter(
            (candidate) => candidate.liveChannel != null
        );
        const skipped = candidates.length - fixable.length;

        if (isEmpty(fixable)) {
            console.log(`Nothing to do — all ${candidates.length} are stereo.`);

            return;
        }

        for (const candidate of fixable) {
            console.log(
                `${dryRun ? "would fix" : "fix"} ${describeOne(candidate)}`
            );

            if (!dryRun) {
                await widen(candidate);
            }
        }

        const verb = dryRun ? "would convert" : "converted";
        const note = skipped === 0 ? "" : `, left ${skipped} already stereo`;

        console.log(`\n${verb} ${fixable.length} to stereo${note}`);

        if (!dryRun) {
            console.log("Run `npx beets prep-samples` to re-render them.");
        }
    }
}

/** Every audio file at or below one argument, which may be a file or a dir. */
async function collect(path: string): Promise<string[]> {
    const absolute = resolve(path);
    const entry = await stat(absolute).catch((cause: unknown) => {
        if ((cause as NodeJS.ErrnoException).code !== "ENOENT") {
            throw cause;
        }

        throw new Error(
            `${path}: no such file or directory` +
                (isAbsolute(path)
                    ? ""
                    : `\n  relative paths are read from ${process.cwd()}`),
            { cause }
        );
    });

    if (!entry.isDirectory()) {
        return isAudio(absolute) ? [absolute] : [];
    }

    const entries = await readdir(absolute, { withFileTypes: true });
    const nested = await Promise.all(
        entries.map((child) => collect(join(absolute, child.name)))
    );

    return nested.flat();
}

/** Reports which committed sources are mono, without changing any of them. */
async function survey(): Promise<void> {
    await requireSampleSourceRoot(SOURCE_ROOT);

    const sources = await SourceTree.discover(SOURCE_ROOT);
    const candidates = await describe(sources.map((source) => source.path));
    const mono = candidates.filter((candidate) => candidate.channels === MONO);
    const oneSided = candidates.filter(
        (candidate) =>
            candidate.channels > MONO && candidate.liveChannel != null
    );

    console.log(`${mono.length} of ${candidates.length} sources are mono.\n`);

    countByFolder(mono).forEach(([folder, count]) => {
        console.log(`  ${count.toString().padStart(4)}  ${folder}`);
    });

    if (!isEmpty(oneSided)) {
        console.log(
            `\n${oneSided.length} more declare two channels but only use one,` +
                ` so they play to one ear:\n`
        );

        oneSided.forEach((candidate) => {
            console.log(`  ${describeOne(candidate)}`);
        });
    }

    console.log("\nPass paths to convert them, e.g.");
    console.log(`  npx beets fix-mono "${join(SOURCE_ROOT, "boombap/loops")}"`);
    console.log(
        `  npx beets fix-mono --dry-run "${join(SOURCE_ROOT, "boombap")}"`
    );
}

/** Rewrites one file in place, via a sibling so a failure leaves it intact. */
async function widen(candidate: Candidate): Promise<void> {
    const { codec, liveChannel, path } = candidate;
    const temporary = `${path}.stereo${extname(path)}`;

    await Ffmpeg.toStereo({
        channel: liveChannel ?? 0,
        codec,
        input: path,
        output: temporary,
    });
    await rename(temporary, path);
}

/**
 * Decides whether each file is effectively mono, and which channel carries the
 * audio.
 */
async function describe(paths: string[]): Promise<Candidate[]> {
    return Promise.all(
        paths.map(async (path) => {
            const { channels, codec } = await Ffmpeg.probe(path);

            if (channels === MONO) {
                return { channels, codec, imbalance: 0, liveChannel: 0, path };
            }

            if (channels !== STEREO) {
                return {
                    channels,
                    codec,
                    imbalance: 0,
                    liveChannel: null,
                    path,
                };
            }

            const [left, right] = await Ffmpeg.channelLevels(path);
            const imbalance = Math.abs(left.rms - right.rms);
            const louderChannel = left.rms > right.rms ? 0 : 1;
            const liveChannel =
                imbalance < DEAD_CHANNEL_DB ? null : louderChannel;

            return { channels, codec, imbalance, liveChannel, path };
        })
    );
}

function countByFolder(candidates: Candidate[]): [string, number][] {
    const counts = new Map<string, number>();

    candidates.forEach((candidate) => {
        const folder = label(candidate.path).split("/").slice(0, 3).join("/");

        counts.set(folder, (counts.get(folder) ?? 0) + 1);
    });

    return sortBy([...counts.entries()], ([, first]) => -first);
}

function describeOne(candidate: Candidate): string {
    const { channels, imbalance, liveChannel } = candidate;

    if (channels === MONO) {
        return `mono          ${label(candidate.path)}`;
    }

    const side = liveChannel === 0 ? "left" : "right";

    return `${imbalance.toFixed(1).padStart(5)} dB ${side.padEnd(6)}${label(candidate.path)}`;
}

function isAudio(path: string): boolean {
    return SourceTree.audioExtensions.includes(extname(path).toLowerCase());
}

/** Repo-relative where that reads better, absolute where it would not. */
function label(path: string): string {
    const short = relative(ROOT, path);

    return short.startsWith("..") ? path : short;
}

export { collect, FixMono };
