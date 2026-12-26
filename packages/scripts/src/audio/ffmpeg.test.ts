import { describe, expect, it } from "vitest";
import { Ffmpeg } from "./ffmpeg.ts";

describe("Ffmpeg", () => {
    describe("renderArgs", () => {
        const options = {
            filters: ["loudnorm=I=-16", "aresample=48000"],
            input: "in.wav",
            output: "out.mp3",
        };

        it("applies the filter chain in the order given", () => {
            const args = Ffmpeg.renderArgs(options);

            expect(args[args.indexOf("-af") + 1]).toBe(
                "loudnorm=I=-16,aresample=48000"
            );
        });

        it("omits the filter flag entirely when there are no filters", () => {
            const args = Ffmpeg.renderArgs({ ...options, filters: [] });

            expect(args).not.toContain("-af");
        });

        it("encodes MP3 at 192kbps and 48kHz", () => {
            const args = Ffmpeg.renderArgs(options);

            expect(args[args.indexOf("-c:a") + 1]).toBe("libmp3lame");
            expect(args[args.indexOf("-b:a") + 1]).toBe("192k");
            expect(args[args.indexOf("-ar") + 1]).toBe("48000");
        });

        it("renders bitexact, so a re-run does not rewrite the file", () => {
            const args = Ffmpeg.renderArgs(options);

            expect(args[args.indexOf("-fflags") + 1]).toBe("+bitexact");
            expect(args[args.indexOf("-flags:a") + 1]).toBe("+bitexact");
            expect(args.indexOf("-fflags")).toBeGreaterThan(
                args.indexOf("in.wav")
            );
        });

        it("writes the output last", () => {
            const args = Ffmpeg.renderArgs(options);

            expect(args[args.length - 1]).toBe("out.mp3");
        });

        it("writes gapless metadata so decoders can remove delay and padding", () => {
            const args = Ffmpeg.renderArgs(options);

            expect(args[args.indexOf("-write_xing") + 1]).toBe("1");
        });

        it("allows an explicit bitrate override", () => {
            const args = Ffmpeg.renderArgs({ ...options, bitrate: "256k" });

            expect(args[args.indexOf("-b:a") + 1]).toBe("256k");
        });
    });
});
