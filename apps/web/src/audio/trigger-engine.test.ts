import type { CompiledTrigger, SampleTrigger } from "@beets/common";
import { TrackCompiler } from "@beets/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TriggerEngine } from "@/audio/trigger-engine";
import { TrackFactory } from "@/test/factories";

const mocks = vi.hoisted(() => ({
    connectGain: vi.fn(),
    disposed: 0,
    scheduled: [] as { callback: (time: number) => void; time: unknown }[],
    sources: [] as { fadeIn: number; fadeOut: number; onended: () => void }[],
    started: [] as {
        duration: number | undefined;
        gain: number;
        offset: number;
        rate: number;
        time: number;
    }[],
}));

vi.mock("tone", () => {
    type GainOptions = { gain: number };

    class Gain {
        gain: { value: number };

        constructor(options: GainOptions) {
            this.gain = { value: options.gain };
        }

        connect(destination: unknown): this {
            mocks.connectGain(destination);

            return this;
        }

        dispose(): void {
            mocks.disposed += 1;
        }
    }

    type ConstructorOptions = {
        fadeIn?: number;
        fadeOut?: number;
        gain?: Gain;
        playbackRate: number;
    };

    class ToneBufferSource {
        fadeIn: number;

        fadeOut: number;

        onended: () => void = () => undefined;

        #gain = 1;

        #rate: number;

        constructor(options: ConstructorOptions) {
            this.fadeIn = options.fadeIn ?? 0;
            this.fadeOut = options.fadeOut ?? 0;
            this.#rate = options.playbackRate;
            mocks.sources.push(this);
        }

        connect(node: Gain): this {
            this.#gain = node.gain.value;

            return this;
        }

        dispose(): void {
            mocks.disposed += 1;
        }

        start(time: number, offset: number, duration?: number): void {
            mocks.started.push({
                duration,
                gain: this.#gain,
                offset,
                rate: this.#rate,
                time,
            });
        }
    }

    const Transport = {
        schedule: (callback: (time: number) => void, time: unknown) => {
            mocks.scheduled.push({ callback, time });

            return mocks.scheduled.length;
        },
    };

    return { Gain, getContext: () => undefined, ToneBufferSource, Transport };
});

vi.mock("@/audio/sample-buffers", () => ({
    SampleBuffers: {
        get: (sampleId: string) =>
            sampleId === "missing" ? undefined : { name: sampleId },
    },
}));

describe("TriggerEngine", () => {
    beforeEach(() => {
        mocks.connectGain.mockClear();
        mocks.scheduled.length = 0;
        mocks.started.length = 0;
        mocks.disposed = 0;
        mocks.sources.length = 0;
    });

    describe("schedule", () => {
        it("schedules one transport event per trigger", () => {
            const result = TriggerEngine.schedule({
                destination: {} as never,
                triggers: [triggerFor({ time: 0 }), triggerFor({ time: 1 })],
            });

            expect(result).toHaveLength(2);
            expect(mocks.scheduled.map((entry) => entry.time)).toEqual([0, 1]);
        });

        it("skips a trigger whose buffer never loaded", () => {
            const result = TriggerEngine.schedule({
                destination: {} as never,
                triggers: [triggerFor({ sampleId: "missing" })],
            });

            expect(result).toEqual([]);
            expect(mocks.scheduled).toHaveLength(0);
        });

        it("connects a voice to the output selected for its trigger", () => {
            const track = {} as never;
            const trigger = triggerFor({ velocity: 0.6 });
            const destination = vi.fn(() => track);

            TriggerEngine.schedule({ destination, triggers: [trigger] });
            mocks.scheduled[0].callback(4);

            expect(destination).toHaveBeenCalledExactlyOnceWith(trigger);
            expect(mocks.connectGain).toHaveBeenCalledExactlyOnceWith(track);
            expect(mocks.started[0].gain).toBe(0.6);
        });

        it("plays the requested region at the requested level", () => {
            TriggerEngine.schedule({
                destination: {} as never,
                triggers: [
                    triggerFor({ duration: 0.25, offset: 1.5, velocity: 0.6 }),
                ],
            });
            mocks.scheduled[0].callback(4);

            expect(mocks.started[0]).toEqual({
                duration: 0.25,
                gain: 0.6,
                offset: 1.5,
                rate: 1,
                time: 4,
            });
        });

        it("plays the compiled rate without applying transposition again", () => {
            TriggerEngine.schedule({
                destination: {} as never,
                triggers: [triggerFor({ transpose: 12 })],
            });
            mocks.scheduled[0].callback(0);

            expect(mocks.started[0].rate).toBeCloseTo(2, 6);
        });

        it("releases the voice and its gain when the sound ends", () => {
            TriggerEngine.schedule({
                destination: {} as never,
                triggers: [triggerFor({})],
            });
            mocks.scheduled[0].callback(0);
            mocks.sources[0].onended();

            // The source and the gain node that carried its velocity
            expect(mocks.disposed).toBe(2);
        });

        it("allocates a separate voice per hit, so sounds can overlap", () => {
            TriggerEngine.schedule({
                destination: {} as never,
                triggers: [
                    triggerFor({ time: 0 }),
                    triggerFor({ time: 0.125 }),
                ],
            });
            mocks.scheduled[0].callback(0);
            mocks.scheduled[1].callback(0.125);

            expect(mocks.sources).toHaveLength(2);
            expect(mocks.sources[0]).not.toBe(mocks.sources[1]);
        });
    });

    describe("fades", () => {
        it.each([0, 0.012])(
            "preserves explicit compiled fades of %s",
            (fade) => {
                play({
                    ...triggerFor({ duration: 0.5, offset: 1.5 }),
                    fadeIn: fade,
                    fadeOut: fade,
                });
                expect(mocks.sources[0].fadeIn).toBe(fade);
                expect(mocks.sources[0].fadeOut).toBe(fade);
            }
        );

        /** Starting or stopping mid-waveform clicks. */
        it("ramps a hit that starts partway into its buffer", () => {
            play(triggerFor({ duration: 0.5, offset: 1.5 }));

            expect(mocks.sources[0].fadeIn).toBeGreaterThan(0);
            expect(mocks.sources[0].fadeOut).toBeGreaterThan(0);
        });

        it("leaves a whole-file hit's attack alone", () => {
            play(triggerFor({ offset: 0 }));

            expect(mocks.sources[0].fadeIn).toBe(0);
        });

        it("does not ramp out a hit that plays to its end", () => {
            play(triggerFor({ duration: undefined, offset: 0 }));

            expect(mocks.sources[0].fadeOut).toBe(0);
        });

        it("keeps the fades short enough to stay out of the way", () => {
            play(triggerFor({ duration: 0.5, offset: 1.5 }));

            expect(mocks.sources[0].fadeIn).toBeLessThan(0.01);
            expect(mocks.sources[0].fadeOut).toBeLessThan(0.03);
        });
    });
});

/** Schedules one trigger and fires it, so the voice exists to inspect. */
function play(trigger: CompiledTrigger): void {
    TriggerEngine.schedule({ destination: {} as never, triggers: [trigger] });
    mocks.scheduled[0].callback(0);
}

function triggerFor(overrides: Partial<SampleTrigger>): CompiledTrigger {
    const trigger: SampleTrigger = {
        layer: "drums",
        offset: 0,
        sampleId: "boombap/kick-01",
        time: 0,
        velocity: 1,
        ...overrides,
    };

    return TrackCompiler.compile(TrackFactory.build({ triggers: [trigger] }))
        .triggers[0];
}
