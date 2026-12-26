import { describe, expect, it } from "vitest";
import { Signals } from "../test/signals.ts";
import { Chroma } from "./chroma.ts";

describe("Chroma", () => {
    describe("pitch analysis", () => {
        describe("profile", () => {
            it("puts a 440 Hz sine in the A pitch class", () => {
                const samples = Signals.tone(2, 440);

                const result = Chroma.profile(samples, Signals.sampleRate);
                const loudest = result.indexOf(Math.max(...result));

                expect(loudest).toBe(9);
            });
        });

        describe("estimateKey", () => {
            it("identifies a C major triad as C major", () => {
                const samples = Signals.chord(2, [261.63, 329.63, 392.0]);

                const result = Chroma.estimateKey(samples, Signals.sampleRate);

                expect(result.key).toBe("C");
                expect(result.mode).toBe("major");
            });

            it("identifies an A minor triad as A minor", () => {
                const samples = Signals.chord(2, [220.0, 261.63, 329.63]);

                const result = Chroma.estimateKey(samples, Signals.sampleRate);

                expect(result.key).toBe("A");
                expect(result.mode).toBe("minor");
            });

            it("returns no key and no confidence for silence", () => {
                const samples = Signals.silence(1);

                const result = Chroma.estimateKey(samples, Signals.sampleRate);

                expect(result.key).toBeNull();
                expect(result.confidence).toBe(0);
            });
        });
    });

    describe("synthetic pitch signals", () => {
        it("agrees on the key of a sustained triad", () => {
            const samples = Signals.chord(3, [261.63, 311.13, 392.0]);

            const result = Chroma.estimateKey(samples, Signals.sampleRate);

            expect(result.key).toBe("C");
            expect(result.mode).toBe("minor");
        });

        it("reports no usable key for a noise burst", () => {
            const samples = Signals.concat(
                Signals.decay(0.05, 4),
                Signals.decay(0.4, 20)
            );

            const result = Chroma.estimateKey(samples, Signals.sampleRate);

            // Percussive material has no key; a low confidence is the honest
            // answer and is what stops it being written into the manifest.
            expect(result.confidence).toBeLessThan(0.5);
        });
    });
});
