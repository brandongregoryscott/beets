import { describe, expect, it } from "vitest";
import { RenderPlanner } from "./render-plan.ts";

describe("RenderPlanner", () => {
    describe("ambienceGain", () => {
        it("turns down a bed louder than the target", () => {
            const gain = RenderPlanner.ambienceGain({
                lufs: -5.9,
                truePeak: -0.8,
            });

            expect(gain).toBe(-18.1);
        });

        it("leaves a bed quieter than the target alone", () => {
            const gain = RenderPlanner.ambienceGain({
                lufs: -39.9,
                truePeak: -7.5,
            });

            expect(gain).toBe(0);
        });

        it("never boosts, because a quiet bed is a decision", () => {
            // loudnorm is two-way, which is why ambience opts out of it: at a
            // musical target it would lift a vinyl noise floor into a roar.
            const gain = RenderPlanner.ambienceGain({
                lufs: -60,
                truePeak: -30,
            });

            expect(gain).toBe(0);
        });

        it("trims a clipped bed even when its loudness is fine", () => {
            const gain = RenderPlanner.ambienceGain({
                lufs: -21,
                truePeak: 0.7,
            });

            expect(gain).toBe(-3.7);
        });

        it("takes whichever of loudness and peak asks for more", () => {
            const gain = RenderPlanner.ambienceGain({
                lufs: -23.2,
                truePeak: -1,
            });

            expect(gain).toBe(-2);
        });

        it("leaves a bed too short to measure alone", () => {
            const gain = RenderPlanner.ambienceGain({
                lufs: null,
                truePeak: -0.5,
            });

            expect(gain).toBe(0);
        });
    });

    describe("build", () => {
        it("levels and pins the exact sample count", () => {
            const result = RenderPlanner.build({
                duration: 10.4,
                gainDb: null,
                loudnorm: true,
                strategy: "stretch",
                tailSeconds: 0,
                targetDuration: 10.666667,
            });

            expect(result.filters).toContain("loudnorm=I=-16:TP=-1.5:LRA=11");
            expect(result.filters).toContain("apad=whole_len=512000");
            expect(result.filters).toContain("atrim=end_sample=512000");
        });

        it("does not stretch, because rubberband already did", () => {
            // Stretching happens in a separate rubberband pass, so by the time
            // ffmpeg runs the input is already the target length. A stretch
            // filter here would apply the ratio twice.
            const result = RenderPlanner.build({
                duration: 10.4,
                gainDb: null,
                loudnorm: true,
                strategy: "stretch",
                tailSeconds: 0,
                targetDuration: 10.666667,
            });

            expect(
                result.filters.some(
                    (filter) =>
                        filter.startsWith("rubberband") ||
                        filter.startsWith("atempo")
                )
            ).toBe(false);
        });

        it("attenuates by an exact gain instead of levelling", () => {
            // Ambience's alternative to loudnorm: one-way, so a bed is only
            // ever turned down. See ambienceGain for why it cannot be
            // loudnorm.
            const result = RenderPlanner.build({
                duration: 8,
                gainDb: -18.1,
                loudnorm: false,
                strategy: "loop",
                tailSeconds: 0,
                targetDuration: null,
            });

            expect(result.filters).toContain("volume=-18.1dB");
        });

        it("adds no filter for a bed that needs no attenuation", () => {
            const result = RenderPlanner.build({
                duration: 8,
                gainDb: 0,
                loudnorm: false,
                strategy: "loop",
                tailSeconds: 0,
                targetDuration: null,
            });

            expect(
                result.filters.some((filter) => filter.startsWith("volume="))
            ).toBe(false);
        });

        it("resamples after loudnorm, because loudnorm outputs 192kHz", () => {
            // Sample-count trimming placed before this resample counts at
            // 192kHz and lands at a quarter of the intended length.
            const result = RenderPlanner.build({
                duration: 10.4,
                gainDb: null,
                loudnorm: true,
                strategy: "stretch",
                tailSeconds: 0,
                targetDuration: 10.666667,
            });

            const loudnormAt = result.filters.findIndex((filter) =>
                filter.startsWith("loudnorm")
            );
            const resampleAt = result.filters.indexOf("aresample=48000");
            const trimAt = result.filters.findIndex((filter) =>
                filter.startsWith("atrim=end_sample")
            );

            expect(loudnormAt).toBeLessThan(resampleAt);
            expect(resampleAt).toBeLessThan(trimAt);
        });

        it("leaves ambience unlevelled, unfitted and unfaded", () => {
            const result = RenderPlanner.build({
                duration: 51.22,
                gainDb: null,
                loudnorm: false,
                strategy: "loop",
                tailSeconds: 0,
                targetDuration: null,
            });

            expect(result.filters).toEqual(["aresample=48000"]);
            expect(result.targetDuration).toBeNull();
        });

        it("trims a one-shot tail without fitting it to bars", () => {
            const result = RenderPlanner.build({
                duration: 15.92,
                gainDb: null,
                loudnorm: true,
                strategy: "trim-fade",
                tailSeconds: 0.33,
                targetDuration: null,
            });

            expect(result.filters).toContain("atrim=end=15.59");
            expect(
                result.filters.some((filter) => filter.startsWith("apad"))
            ).toBe(false);
            expect(result.filters).toContain("afade=t=out:st=15.585:d=0.005");
        });

        it.each([
            { duration: 0.2, fade: "0.005", tailSeconds: 0.2, trim: "0.01" },
            { duration: 1, fade: "0.995", tailSeconds: 0, trim: "1" },
        ])(
            "fades a trimmed tail with duration=$duration and tail=$tailSeconds",
            ({ duration, fade, tailSeconds, trim }) => {
                const result = RenderPlanner.build({
                    duration,
                    gainDb: null,
                    loudnorm: false,
                    strategy: "trim-fade",
                    tailSeconds,
                    targetDuration: null,
                });

                expect(result.filters).toContain(`atrim=end=${trim}`);
                expect(result.filters).toContain(
                    `afade=t=out:st=${fade}:d=0.005`
                );
            }
        );

        it("places fitted fades at the target duration after trimming", () => {
            const result = RenderPlanner.build({
                duration: 3,
                gainDb: null,
                loudnorm: false,
                strategy: "trim-fade",
                tailSeconds: 1,
                targetDuration: 1,
            });

            expect(result.filters).toContain("atrim=end=2");
            expect(result.filters).toContain("atrim=end_sample=48000");
            expect(result.filters).toContain("afade=t=out:st=0.995:d=0.005");
        });

        it("keeps both fades within a source shorter than the minimum trim length", () => {
            const result = RenderPlanner.build({
                duration: 0.004,
                gainDb: null,
                loudnorm: false,
                strategy: "trim-fade",
                tailSeconds: 0,
                targetDuration: null,
            });

            expect(result.filters).toContain("atrim=end=0.004");
            expect(result.filters).toContain("afade=t=in:st=0:d=0.002");
            expect(result.filters).toContain("afade=t=out:st=0.002:d=0.002");
        });

        it("cuts a far-off sound to length instead of stretching it", () => {
            const result = RenderPlanner.build({
                duration: 60,
                gainDb: null,
                loudnorm: true,
                strategy: "trim-crossfade",
                tailSeconds: 0,
                targetDuration: 42.666667,
            });

            expect(
                result.filters.some((filter) => filter.startsWith("rubberband"))
            ).toBe(false);
            expect(result.filters).toContain("atrim=end_sample=2048000");
        });
    });
});
