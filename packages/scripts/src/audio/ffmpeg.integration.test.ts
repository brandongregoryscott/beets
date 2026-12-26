import { sumBy } from "lodash-es";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RenderPlanner } from "../prep/render-plan.ts";
import { Ffmpeg } from "./ffmpeg.ts";

const available =
    spawnSync(process.env.FFMPEG_BIN ?? "ffmpeg", ["-version"]).status === 0;

let directory: string;

// CI must run these, so a missing ffmpeg fails there instead of skipping.
describe.skipIf(!available && process.env.CI == null)("MP3 round trip", () => {
    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), "mp3-round-trip-"));
    });

    afterEach(async () => {
        await rm(directory, { force: true, recursive: true });
    });

    it.each([480, 13037, 256000])(
        "preserves %i decoded samples and the impulse offset",
        async (frames) => {
            const impulse = Math.floor(frames / 2);
            const input = join(directory, "source.wav");
            const output = join(directory, "render.mp3");

            await writeFile(input, impulseWav(frames, impulse));
            await Ffmpeg.render({ filters: [], input, output });

            const decoded = await Ffmpeg.decode(output, Ffmpeg.renderRate);

            expect(decoded.length).toBe(frames);

            const peak = decoded.reduce(
                (maximum, value, index) =>
                    Math.abs(value) > Math.abs(decoded[maximum])
                        ? index
                        : maximum,
                0
            );

            expect(peak).toBe(impulse);
        }
    );

    it("renders identical bytes on repeated encodes", async () => {
        const input = join(directory, "source.wav");
        const first = join(directory, "first.mp3");
        const second = join(directory, "second.mp3");

        await writeFile(input, impulseWav(13037, 5000));
        await Ffmpeg.render({ filters: [], input, output: first });
        await Ffmpeg.render({ filters: [], input, output: second });

        expect(await readFile(first)).toEqual(await readFile(second));
    });

    it("fades the decoded end of a trimmed one-shot", async () => {
        const input = join(directory, "tone.wav");
        const output = join(directory, "trimmed.mp3");

        await writeFile(
            input,
            pcmWav(4800, (frame) =>
                Math.round(
                    12000 *
                        Math.cos(
                            (2 * Math.PI * 1000 * frame) / Ffmpeg.renderRate
                        )
                )
            )
        );

        const plan = RenderPlanner.build({
            duration: 0.1,
            gainDb: null,
            loudnorm: false,
            strategy: "trim-fade",
            tailSeconds: 0.02,
            targetDuration: null,
        });

        await Ffmpeg.render({ filters: plan.filters, input, output });

        const decoded = await Ffmpeg.decode(output, Ffmpeg.renderRate);
        const beforeFade = rms(decoded.slice(-720, -480));
        const end = rms(decoded.slice(-48));

        expect(decoded.length).toBe(3840);
        expect(beforeFade).toBeGreaterThan(0.1);
        expect(end).toBeLessThan(beforeFade * 0.3);
    });
});

function impulseWav(frames: number, impulse: number): Buffer {
    return pcmWav(frames, (frame) => (frame === impulse ? 24000 : 0));
}

function pcmWav(frames: number, sampleAt: (frame: number) => number): Buffer {
    const channels = 2;
    const bytes = frames * channels * 2;
    const buffer = Buffer.alloc(44 + bytes);

    buffer.write("RIFF", 0);
    buffer.writeUInt32LE(36 + bytes, 4);
    buffer.write("WAVEfmt ", 8);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(channels, 22);
    buffer.writeUInt32LE(Ffmpeg.renderRate, 24);
    buffer.writeUInt32LE(Ffmpeg.renderRate * channels * 2, 28);
    buffer.writeUInt16LE(channels * 2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write("data", 36);
    buffer.writeUInt32LE(bytes, 40);

    for (let frame = 0; frame < frames; frame++) {
        for (let channel = 0; channel < channels; channel++) {
            buffer.writeInt16LE(
                sampleAt(frame),
                44 + (frame * channels + channel) * 2
            );
        }
    }

    return buffer;
}

function rms(samples: Float32Array): number {
    return Math.sqrt(sumBy(samples, (value) => value * value) / samples.length);
}
