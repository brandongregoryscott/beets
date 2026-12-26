import { describe, expect, it } from "vitest";
import { Signals } from "../test/signals.ts";
import { Envelope } from "./envelope.ts";

describe("Envelope", () => {
    describe("describe", () => {
        it("reports a fast attack and low sustain for a percussive decay", () => {
            const samples = Signals.decay(0.4, 40);

            const result = Envelope.describe(samples, Signals.sampleRate);

            expect(result.attackSeconds).toBeLessThan(0.02);
            expect(result.sustainRatio).toBeLessThan(0.2);
            expect(result.peak).toBeGreaterThan(0);
        });

        it("reports a slow attack and high sustain for a swelling pad", () => {
            const samples = Signals.pad(4);

            const result = Envelope.describe(samples, Signals.sampleRate);

            expect(result.attackSeconds).toBeGreaterThan(0.05);
            expect(result.sustainRatio).toBeGreaterThan(0.6);
        });

        it("measures trailing silence as tail", () => {
            const samples = Signals.concat(
                Signals.tone(1, 440),
                Signals.silence(1)
            );

            const result = Envelope.describe(samples, Signals.sampleRate);

            expect(result.tailSeconds).toBeGreaterThan(0.8);
        });
    });
});
