import { Args, Command } from "@oclif/core";
import { isEmpty } from "lodash-es";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { sampleSourceRoot } from "./prep/sample-source-root.ts";

type Voice = {
    /** lavfi source plus filter chain, as one -filter_complex-free -af pair */
    filters: string;
    name: string;

    source: string;

    /** Directory under the station, which declares the sample type */
    type: string;
};

const run = promisify(execFile);

const ROOT = resolve(import.meta.dirname, "..");

const SOURCE_ROOT = sampleSourceRoot(ROOT);

const binary = process.env.FFMPEG_BIN ?? "ffmpeg";

/**
 * Synthesised stand-ins so the pipeline is audible before a real kit exists.
 * Noise sources carry an explicit seed so output is reproducible.
 */
const VOICES: Voice[] = [
    {
        filters: "afade=t=out:st=0:d=0.45:curve=exp",
        name: "kick",
        source: "sine=frequency=55:duration=0.45",
        type: "drums/placeholder/kick",
    },
    {
        filters: "highpass=f=700,afade=t=out:st=0:d=0.22:curve=exp",
        name: "snare",
        source: "anoisesrc=d=0.22:c=white:a=0.7:seed=1",
        type: "drums/placeholder/snare",
    },
    {
        filters: "highpass=f=7000,afade=t=out:st=0:d=0.05:curve=exp",
        name: "hat-closed",
        source: "anoisesrc=d=0.05:c=white:a=0.5:seed=2",
        type: "drums/placeholder/closed-hat",
    },
    {
        filters: "highpass=f=6000,afade=t=out:st=0:d=0.3:curve=exp",
        name: "hat-open",
        source: "anoisesrc=d=0.3:c=white:a=0.4:seed=3",
        type: "drums/placeholder/open-hat",
    },
    {
        // C2, so a bass line transposes by scale degree from a known root
        filters: "afade=t=out:st=0:d=1.1:curve=exp",
        name: "bass-c2",
        source: "sine=frequency=65.406:duration=1.1",
        type: "one-shots/bass",
    },
    {
        // A sustained C major triad, 2 bars at 90bpm.
        filters: "volume=0.4,afade=t=in:st=0:d=0.05",
        name: "pad-cmaj",
        source:
            "sine=frequency=261.63:duration=5.334[a];" +
            "sine=frequency=329.63:duration=5.334[b];" +
            "sine=frequency=392:duration=5.334[c];" +
            "[a][b][c]amix=inputs=3",
        type: "loops/placeholder",
    },
    {
        /**
         * A C major arpeggio, deliberately 4.8% longer than two bars at 90bpm
         * so prep has to stretch it.
         */
        filters: "volume=0.5",
        name: "arp-cmaj-offgrid",
        source: [
            "sine=frequency=261.63:duration=1.4,afade=t=out:st=0:d=1.4:curve=exp[a]",
            "sine=frequency=329.63:duration=1.4,afade=t=out:st=0:d=1.4:curve=exp[b]",
            "sine=frequency=392:duration=1.4,afade=t=out:st=0:d=1.4:curve=exp[c]",
            "sine=frequency=523.25:duration=1.4,afade=t=out:st=0:d=1.4:curve=exp[d]",
            "[a]adelay=0[a1]",
            "[b]adelay=1400[b1]",
            "[c]adelay=2800[c1]",
            "[d]adelay=4200[d1]",
            "[a1][b1][c1][d1]amix=inputs=4:normalize=0",
        ].join(";"),
        type: "loops/example",
    },
    {
        /**
         * A two-bar break at 90bpm with distinct pitches, so each slice is
         * identifiable once re-sequenced.
         */
        filters: "volume=0.5",
        name: "break-eight",
        source: [
            ...[440, 587.33, 349.23, 659.25, 392, 523.25, 293.66, 493.88].map(
                (frequency, index) =>
                    `sine=frequency=${String(frequency)}:duration=0.5,` +
                    `afade=t=out:st=0:d=0.5:curve=exp,` +
                    `adelay=${String(index * 667)}[h${String(index)}]`
            ),
            "[h0][h1][h2][h3][h4][h5][h6][h7]amix=inputs=8:normalize=0",
        ].join(";"),
        type: "chops/example",
    },
    {
        /** Eight seconds of quiet surface noise. */
        filters: "volume=0.35",
        name: "vinyl",
        source: [
            "anoisesrc=d=8:c=pink:a=0.35:seed=4,lowpass=f=5200,highpass=f=120[bed]",
            "anoisesrc=d=8:c=white:a=0.12:seed=5,highpass=f=3000,tremolo=f=7:d=0.9[crackle]",
            "[bed][crackle]amix=inputs=2:normalize=0",
        ].join(";"),
        type: "ambience/placeholder",
    },
];

/** Stations to write to, unless one is passed as an argument. */
const DEFAULT_STATIONS = ["boombap"];

class MakePlaceholderKit extends Command {
    static override args = {
        station: Args.string({
            description:
                "Station recipe ID (repeat for multiple Stations, defaults to boombap)",
        }),
    };

    static override description =
        "Write a synthesized placeholder kit into the source library.";

    static override strict = false;

    async run(): Promise<void> {
        const { raw } = await this.parse(MakePlaceholderKit);

        const requested = raw.flatMap((token) =>
            token.type === "arg" ? [token.input] : []
        );
        const stations = !isEmpty(requested) ? requested : DEFAULT_STATIONS;

        for (const station of stations) {
            for (const voice of VOICES) {
                const directory = join(SOURCE_ROOT, station, voice.type);

                await mkdir(directory, { recursive: true });

                const output = join(directory, `${voice.name}.wav`);

                await run(binary, [
                    "-y",
                    "-v",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    voice.source,
                    "-af",
                    voice.filters,
                    "-ar",
                    "48000",
                    "-ac",
                    "1",
                    // Bitexact keeps the encoder's version string out of the
                    // file, so an ffmpeg upgrade alone does not rewrite it
                    "-fflags",
                    "+bitexact",
                    "-flags:a",
                    "+bitexact",
                    output,
                ]);

                console.log(`${station}/${voice.type}/${voice.name}.wav`);
            }
        }

        console.log("\nDone");
        console.log("Run: npx beets prep-samples");
    }
}

export { MakePlaceholderKit };
