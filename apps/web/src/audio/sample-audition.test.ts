import type { PreparedSample } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SampleAudition } from "@/audio/sample-audition";

const mocks = vi.hoisted(() => ({
    attack: vi.fn<() => void>(),
    drones: [] as { disposed: boolean; released: boolean }[],
    /** Each source's onended, so a test can end a sample the way Tone would */
    ended: [] as (() => void)[],
    get: vi.fn(),
    load: vi.fn<() => Promise<void>>(),
    sources: [] as { disposed: boolean; started: boolean; stopped: boolean }[],
    startSource:
        vi.fn<
            (
                time: number,
                offset: number,
                duration?: number,
                gain?: number
            ) => void
        >(),
    unlock: vi.fn<() => Promise<void>>(),
}));

vi.mock("tone", () => {
    class ToneBufferSource {
        onended: () => void = () => undefined;

        #state = { disposed: false, started: false, stopped: false };

        constructor() {
            mocks.sources.push(this.#state);
        }

        dispose(): void {
            this.#state.disposed = true;
        }

        start(
            time: number,
            offset: number,
            duration?: number,
            gain?: number
        ): void {
            mocks.startSource(time, offset, duration, gain);
            this.#state.started = true;
            mocks.ended.push(this.onended);
        }

        stop(): void {
            this.#state.stopped = true;
            this.onended();
        }

        toDestination(): this {
            return this;
        }
    }

    class PolySynth {
        #state = { disposed: false, released: false };

        constructor() {
            mocks.drones.push(this.#state);
        }

        dispose(): void {
            this.#state.disposed = true;
        }

        releaseAll(): void {
            this.#state.released = true;
        }

        toDestination(): this {
            return this;
        }

        triggerAttack(): void {
            mocks.attack();
        }
    }

    return {
        now: () => 0,
        PolySynth,
        start: mocks.unlock,
        Synth: class {},
        ToneBufferSource,
    };
});

vi.mock("@/audio/sample-buffers", () => ({
    SampleBuffers: {
        get: mocks.get,
        load: mocks.load,
    },
}));

const subscriptions: (() => void)[] = [];

describe("SampleAudition", () => {
    beforeEach(() => {
        SampleAudition.stop();
        mocks.drones.length = 0;
        mocks.sources.length = 0;
        mocks.ended.length = 0;
        mocks.get.mockReset().mockReturnValue({ name: "buffer" });
        mocks.attack.mockReset();
        mocks.startSource.mockReset();
        mocks.load.mockReset().mockResolvedValue(undefined);
        mocks.unlock.mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
        subscriptions.splice(0).forEach((unsubscribe) => unsubscribe());

        SampleAudition.stop();
    });

    describe("pending requests", () => {
        it("does not start after Stop during buffer loading", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const playing = SampleAudition.play(sample());

            await Promise.resolve();

            SampleAudition.stop();
            pending.resolve();
            await playing;

            expect(mocks.sources).toHaveLength(0);
            expect(SampleAudition.playingId).toBeUndefined();
        });

        it("does not decode or start after Stop during audio unlock", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.unlock.mockReturnValueOnce(pending.promise);

            const playing = SampleAudition.play(sample());

            SampleAudition.stop();
            pending.resolve();
            await playing;

            expect(mocks.load).not.toHaveBeenCalled();
            expect(mocks.sources).toHaveLength(0);
        });

        it("keeps the newer selection when an earlier load finishes last", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const first = SampleAudition.play(sample("a"));

            await Promise.resolve();

            await SampleAudition.play(sample("b"));
            pending.resolve();
            await first;

            expect(SampleAudition.playingId).toBe("b");
            expect(mocks.sources).toHaveLength(1);
            expect(mocks.sources[0].stopped).toBe(false);
        });

        it("does not start a drone after Stop during audio unlock", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.unlock.mockReturnValueOnce(pending.promise);

            const playing = SampleAudition.playAgainstDrone(
                sample(),
                "C",
                "major"
            );

            SampleAudition.stop();
            pending.resolve();
            await playing;

            expect(mocks.drones).toHaveLength(0);
            expect(mocks.sources).toHaveLength(0);
        });

        it("stops the drone with its sample", async () => {
            await SampleAudition.playAgainstDrone(sample(), "C", "major");

            SampleAudition.stop();

            expect(mocks.drones[0].released).toBe(true);
            expect(mocks.drones[0].disposed).toBe(true);
        });
    });

    describe("lifecycle state", () => {
        it("publishes stable snapshots for loading, playback and completion", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const states: (typeof SampleAudition.state)[] = [];

            subscribe(() => states.push(SampleAudition.state));

            const playing = SampleAudition.play(sample("a"));
            const loading = SampleAudition.state;
            const repeated = SampleAudition.state;

            pending.resolve();
            await playing;
            mocks.ended[0]();

            expect(loading).toBe(repeated);
            expect(states).toEqual([
                { loadingId: "a" },
                { playingId: "a" },
                {},
            ]);
        });

        it("toggles a pending sample off before the UI rerenders", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const first = SampleAudition.toggle(sample("a"));

            await SampleAudition.toggle(sample("a"));
            pending.resolve();
            await first;

            expect(SampleAudition.state).toEqual({});
            expect(mocks.sources).toHaveLength(0);
        });

        it("stops active audio immediately when another sample starts loading", async () => {
            await SampleAudition.playAgainstDrone(sample("a"), "C", "minor");

            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const playing = SampleAudition.play(sample("b"));
            const [{ stopped }] = mocks.sources;
            const [{ disposed: droneDisposed }] = mocks.drones;

            pending.resolve();
            await playing;

            expect(stopped).toBe(true);
            expect(droneDisposed).toBe(true);
            expect(SampleAudition.playingId).toBe("b");
        });

        it("cleans up sample and drone on natural completion", async () => {
            await SampleAudition.playAgainstDrone(sample(), "C", "minor");

            mocks.ended[0]();

            expect(mocks.sources[0].disposed).toBe(true);
            expect(mocks.drones[0].disposed).toBe(true);
            expect(SampleAudition.state).toEqual({});
        });

        it("ignores an old queued ended callback after replacing the audition", async () => {
            await SampleAudition.play(sample("a"));

            const [ended] = mocks.ended;

            await SampleAudition.playAgainstDrone(sample("b"), "C", "minor");

            ended();

            expect(SampleAudition.playingId).toBe("b");
            expect(mocks.sources[1].disposed).toBe(false);
            expect(mocks.drones[0].disposed).toBe(false);
        });

        it("cancels pending playback when the final observer leaves", async () => {
            const unsubscribe = subscribe(vi.fn());
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const playing = SampleAudition.playAgainstDrone(
                sample(),
                "C",
                "major"
            );

            await Promise.resolve();

            unsubscribe();
            pending.resolve();
            await playing;

            expect(SampleAudition.state).toEqual({});
            expect(mocks.sources).toHaveLength(0);
            expect(mocks.drones).toHaveLength(0);
        });

        it("keeps audio until the last observer leaves", async () => {
            const first = subscribe(vi.fn());
            const last = subscribe(vi.fn());

            await SampleAudition.playAgainstDrone(sample("a"), "C", "major");

            first();

            const stillPlaying = SampleAudition.playingId;

            last();

            expect(stillPlaying).toBe("a");
            expect(mocks.sources[0].stopped).toBe(true);
            expect(mocks.drones[0].disposed).toBe(true);
            expect(SampleAudition.state).toEqual({});
        });
    });

    describe("failures", () => {
        it("publishes decode failure without rejecting a fire-and-forget call", async () => {
            mocks.load.mockRejectedValueOnce(new Error("Download failed"));

            const listener = vi.fn();

            subscribe(listener);

            await SampleAudition.playAgainstDrone(sample("a"), "C", "major");

            expect(SampleAudition.state).toEqual({
                error: "Could not audition a: Download failed",
            });
            expect(listener).toHaveBeenCalledTimes(2);
            expect(mocks.sources).toHaveLength(0);
            expect(mocks.drones).toHaveLength(0);
        });

        it("does not decode when audio unlock fails and permits retry", async () => {
            mocks.unlock.mockRejectedValueOnce(new Error("Audio blocked"));

            await SampleAudition.play(sample("a"));

            const failure = SampleAudition.state;
            const loadsBeforeRetry = mocks.load.mock.calls.length;

            await SampleAudition.play(sample("a"));

            expect(failure).toEqual({
                error: "Could not audition a: Audio blocked",
            });
            expect(loadsBeforeRetry).toBe(0);
            expect(SampleAudition.state).toEqual({ playingId: "a" });
        });

        it("ignores failures from an obsolete request", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const first = SampleAudition.play(sample("a"));

            await Promise.resolve();

            await SampleAudition.play(sample("b"));
            pending.reject(new Error("Old download failed"));
            await first;

            expect(SampleAudition.state).toEqual({ playingId: "b" });
            expect(mocks.sources[0].stopped).toBe(false);
        });

        it("reports a missing decoded buffer", async () => {
            mocks.get.mockReturnValueOnce(undefined);

            await SampleAudition.play(sample("a"));

            expect(SampleAudition.state).toEqual({
                error: "Could not audition a: Sample buffer is unavailable.",
            });
            expect(mocks.sources).toHaveLength(0);
        });

        it("disposes the source and drone when starting the sample fails", async () => {
            mocks.startSource.mockImplementationOnce(() => {
                throw new Error("Invalid offset");
            });

            await SampleAudition.playAgainstDrone(sample("a"), "C", "major");

            expect(SampleAudition.state).toEqual({
                error: "Could not audition a: Invalid offset",
            });
            expect(mocks.sources[0].disposed).toBe(true);
            expect(mocks.sources[0].stopped).toBe(false);
            expect(mocks.drones[0].disposed).toBe(true);
        });

        it("disposes the drone when its attack fails", async () => {
            mocks.attack.mockImplementationOnce(() => {
                throw new Error("Synth failed");
            });

            await SampleAudition.playAgainstDrone(sample("a"), "C", "major");

            expect(SampleAudition.state).toEqual({
                error: "Could not audition a: Synth failed",
            });
            expect(mocks.drones[0].disposed).toBe(true);
            expect(mocks.sources).toHaveLength(0);
        });
    });

    describe("play", () => {
        it("starts the sample", async () => {
            await SampleAudition.play(sample());

            expect(mocks.sources).toHaveLength(1);
            expect(mocks.sources[0].started).toBe(true);
            expect(mocks.startSource).toHaveBeenCalledWith(
                0,
                0,
                undefined,
                undefined
            );
        });

        it("starts a slice with its offset and duration", async () => {
            await SampleAudition.play(sample(), {
                duration: 0.25,
                offset: 0.125,
            });

            expect(mocks.startSource).toHaveBeenCalledWith(
                0,
                0.125,
                0.25,
                undefined
            );
        });

        it("auditions a track at the requested gain, including silence", async () => {
            await SampleAudition.toggle(sample(), { gain: 0 });

            expect(mocks.startSource).toHaveBeenCalledWith(0, 0, undefined, 0);
        });

        it("stops the previous sample rather than layering onto it", async () => {
            await SampleAudition.play(sample("a"));
            await SampleAudition.play(sample("b"));

            expect(mocks.sources[0].stopped).toBe(true);
            expect(mocks.sources[0].disposed).toBe(true);
            expect(mocks.sources[1].stopped).toBe(false);
        });

        it("leaves only one thing playing however many times it is called", async () => {
            await SampleAudition.play(sample("a"));
            await SampleAudition.play(sample("b"));
            await SampleAudition.play(sample("c"));
            await SampleAudition.play(sample("d"));

            const live = mocks.sources.filter((source) => !source.disposed);

            expect(live).toHaveLength(1);
        });
    });

    describe("stop", () => {
        it("stops what is playing", async () => {
            await SampleAudition.play(sample());

            SampleAudition.stop();

            expect(mocks.sources[0].stopped).toBe(true);
        });

        it("does nothing when nothing is playing", () => {
            expect(() => SampleAudition.stop()).not.toThrow();
        });

        it("is safe to call twice", async () => {
            await SampleAudition.play(sample());

            SampleAudition.stop();

            expect(() => SampleAudition.stop()).not.toThrow();
        });
    });

    describe("playingId", () => {
        it("names the sample that is playing", async () => {
            await SampleAudition.play(sample("test/a"));

            expect(SampleAudition.playingId).toBe("test/a");
        });

        it("moves to the sample that replaced it", async () => {
            await SampleAudition.play(sample("test/a"));
            await SampleAudition.play(sample("test/b"));

            expect(SampleAudition.playingId).toBe("test/b");
        });

        it("clears when stopped", async () => {
            await SampleAudition.play(sample("test/a"));

            SampleAudition.stop();

            expect(SampleAudition.playingId).toBeUndefined();
        });

        it("clears when the sample reaches its end", async () => {
            await SampleAudition.play(sample("test/a"));

            mocks.ended[0]();

            expect(SampleAudition.playingId).toBeUndefined();
        });

        it("clears when the drone stops", async () => {
            await SampleAudition.playAgainstDrone(sample("test/a"), "C", null);

            SampleAudition.stop();

            expect(SampleAudition.playingId).toBeUndefined();
        });
    });

    describe("subscribe", () => {
        it("notifies a listener when playback starts and stops", async () => {
            const listener = vi.fn();

            subscribe(listener);

            await SampleAudition.play(sample("test/a"));
            SampleAudition.stop();

            expect(listener).toHaveBeenCalledTimes(3);
        });

        it("does not notify for a change that changes nothing", () => {
            const listener = vi.fn();

            subscribe(listener);

            SampleAudition.stop();

            expect(listener).not.toHaveBeenCalled();
        });

        it("stops notifying once unsubscribed", async () => {
            const listener = vi.fn();
            const unsubscribe = subscribe(listener);

            unsubscribe();
            await SampleAudition.play(sample("test/a"));

            expect(listener).not.toHaveBeenCalled();
        });
    });

    describe("drone Stop", () => {
        it("also stops the sample playing over it", async () => {
            await SampleAudition.play(sample());

            SampleAudition.stop();

            expect(mocks.sources[0].stopped).toBe(true);
        });
    });
});

function sample(id = "test/one"): PreparedSample {
    return PreparedSampleFactory.build({ file: `${id}.mp3`, id });
}

function subscribe(listener: () => void): () => void {
    const unsubscribe = SampleAudition.subscribe(listener);

    subscriptions.push(unsubscribe);

    return unsubscribe;
}
