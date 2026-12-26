import { describe, beforeEach, expect, it, vi } from "vitest";
import { Ffmpeg } from "./ffmpeg.ts";

const mocks = vi.hoisted(() => ({ run: vi.fn() }));

vi.mock("node:child_process", () => ({
    execFile: Object.assign(vi.fn(), {
        [Symbol.for("nodejs.util.promisify.custom")]: mocks.run,
    }),
}));

describe("Ffmpeg", () => {
    beforeEach(() => {
        mocks.run.mockReset();
    });

    describe(".loudness", () => {
        it("reads measured loudness and true peak", async () => {
            mocks.run.mockResolvedValue({
                stderr: '{"input_i":"-16.2","input_tp":"-1.1"}',
            });
            await expect(Ffmpeg.loudness("source.wav")).resolves.toEqual({
                lufs: -16.2,
                truePeak: -1.1,
            });
        });

        it.each([
            '{"input_i":broken}',
            '{"input_i":null,"input_tp":"-1"}',
            "{}",
        ])("rejects malformed measurements %s", async (stderr) => {
            mocks.run.mockResolvedValue({ stderr });
            await expect(Ffmpeg.loudness("source.wav")).rejects.toThrow(
                "Invalid loudness measurement for source.wav"
            );
        });

        it("keeps digital silence unmeasurable", async () => {
            mocks.run.mockResolvedValue({
                stderr: '{"input_i":"-inf","input_tp":"-inf"}',
            });
            await expect(Ffmpeg.loudness("silence.wav")).resolves.toEqual({
                lufs: null,
                truePeak: 0,
            });
        });
    });

    describe(".require", () => {
        it("keeps non-installation failures from tool probes intact", async () => {
            const failure = Object.assign(new Error("not executable"), {
                code: "EACCES",
                stderr: "execution denied",
            });

            mocks.run.mockRejectedValue(failure);
            await expect(Ffmpeg.require()).rejects.toBe(failure);
        });

        it("adds an installation hint only for missing executables", async () => {
            const cause = Object.assign(new Error("missing binary"), {
                code: "ENOENT",
            });

            mocks.run.mockRejectedValue(cause);
            await expect(Ffmpeg.require()).rejects.toMatchObject({
                cause,
                message: expect.stringContaining("not found"),
            });
        });
    });
});
