import {
    SampleFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "@beets/common/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "@/audio/audio-engine";
import { CompiledTrackFactory } from "@/test/factories";
import { songTrack } from "@/utilities/song-track";

type ConstructorOptions = { gain?: number };

const mocks = vi.hoisted(() => ({
    ambience: { dispose: vi.fn() },
    gains: [] as {
        connect: (destination: unknown) => void;
        dispose: () => void;
        gain: { value: number };
    }[],
    load: vi.fn(async (): Promise<void> => undefined),
    schedule: vi.fn(),
    start: vi.fn(),
    transport: {
        clear: vi.fn<(id: number) => void>(),
        schedule: vi.fn<(callback: (time: number) => void) => number>(),
        scheduleRepeat: vi.fn<(callback: (time: number) => void) => number>(),
    },
}));

vi.mock("tone", () => ({
    Destination: {},
    Gain: class {
        connect = vi.fn((_destination: unknown) => this);

        dispose = vi.fn();

        gain: { value: number };

        constructor(options: ConstructorOptions = {}) {
            this.gain = { value: options.gain ?? 1 };
            mocks.gains.push(this);
        }

        disconnect() {}
    },
    gainToDb: (gain: number) => gain,
    immediate: () => 0,
    now: () => 0.1,
    Player: class {
        connect = () => this;

        dispose = mocks.ambience.dispose;

        start = vi.fn();

        // Tone rejects a stop when rounding puts the transport before zero.
        stop = () => {
            throw new RangeError("Value must be within [0, Infinity]");
        };

        sync = () => this;
    },
    start: async () => undefined,
    Transport: {
        bpm: { value: 0 },
        clear: mocks.transport.clear,
        getSecondsAtTime: (time: number) => time,
        schedule: mocks.transport.schedule,
        scheduleRepeat: mocks.transport.scheduleRepeat,
        seconds: 0,
        start: mocks.start,
        stop: vi.fn(),
        swing: 0,
    },
}));

vi.mock("@/audio/sample-buffers", () => ({
    SampleBuffers: { get: () => ({}), loadIds: mocks.load },
}));

vi.mock("@/audio/trigger-engine", () => ({
    TriggerEngine: { schedule: mocks.schedule },
}));

const callbacks = { onPositionUpdate: vi.fn(), onTrackEnd: vi.fn() };

describe("AudioEngine", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.gains.length = 0;
        mocks.schedule.mockReset().mockReturnValue([]);
        mocks.transport.schedule.mockReturnValue(1);
        mocks.transport.scheduleRepeat.mockReturnValue(2);
    });

    describe("AudioEngine pending loads", () => {
        it("does not restart after stop during buffer loading", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const engine = new AudioEngine();
            const loaded = engine.load(CompiledTrackFactory.build(), callbacks);

            await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());

            engine.stop();
            pending.resolve();
            await loaded;

            expect(mocks.start).not.toHaveBeenCalled();
            expect(mocks.schedule).not.toHaveBeenCalled();
        });

        it("schedules only the replacement when an older load completes late", async () => {
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const engine = new AudioEngine();
            const old = engine.load(
                CompiledTrackFactory.build({ id: "old" }),
                callbacks
            );

            await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());

            const replacement = CompiledTrackFactory.build({ id: "new" });

            await engine.load(replacement, callbacks);
            pending.resolve();
            await old;

            expect(mocks.start).not.toHaveBeenCalled();
            expect(mocks.schedule).toHaveBeenCalledTimes(1);
            expect(mocks.schedule).toHaveBeenCalledWith(
                expect.objectContaining({ triggers: replacement.triggers })
            );
        });

        it("surfaces active buffer failures", async () => {
            mocks.load.mockRejectedValueOnce(new Error("download failed"));

            const engine = new AudioEngine();

            const loaded = engine.load(CompiledTrackFactory.build(), callbacks);

            await expect(loaded).rejects.toThrow("download failed");
            expect(mocks.start).not.toHaveBeenCalled();
        });
    });

    afterEach(() => vi.useRealTimers());

    it("keeps live track gains independent of sibling tracks, fade and global mute", async () => {
        const kick = SampleFactory.build();
        const snare = SampleFactory.build({ id: "sample000000002" });
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build(),
                            SongEventFactory.build({
                                id: "snare",
                                sampleId: snare.id,
                            }),
                            SongEventFactory.build({
                                atBeat: 1,
                                id: "repeated-kick",
                            }),
                        ],
                        gain: 0,
                    }),
                    SongLayerFactory.build({
                        events: [SongEventFactory.build({ id: "other-kick" })],
                        gain: 0.75,
                        id: "other",
                        name: "Other drums",
                    }),
                ],
            },
        });

        const [drums, other] = song.definition.layers;
        const track = songTrack(song, [kick, snare], { liveMix: true });
        const engine = new AudioEngine();
        const pending = Promise.withResolvers<void>();

        const levels = (nodes: typeof mocks.gains) =>
            nodes.map(({ gain }) => gain.value);

        mocks.load.mockReturnValueOnce(pending.promise);

        mocks.schedule.mockImplementationOnce(({ destination, triggers }) => {
            const [drumKick, drumSnare, otherKick, repeatedKick] =
                triggers.map(destination);

            expect(repeatedKick).toBe(drumKick);
            expect(levels([drumKick, drumSnare, otherKick])).toEqual([
                0, 0.5, 0.75,
            ]);

            return [];
        });

        const loaded = engine.load(track, callbacks);

        engine.setLayerMix([
            { ...drums, gain: 0.5, sampleGains: { [kick.id]: 0 } },
            other,
        ]);
        pending.resolve();
        await loaded;

        const [master, fade, drumKick, drumSnare, otherKick] = mocks.gains;

        expect(levels(mocks.gains)).toEqual([1, 1, 0, 0.5, 0.75]);

        for (const track of [drumKick, drumSnare, otherKick]) {
            expect(track.connect).toHaveBeenCalledExactlyOnceWith(fade);
        }

        expect(fade.connect).toHaveBeenCalledExactlyOnceWith(master);
        engine.setLayerMix([
            { ...drums, gain: 0.5, sampleGains: { [kick.id]: 0.5 } },
            other,
        ]);
        expect(levels(mocks.gains)).toEqual([1, 1, 0.25, 0.5, 0.75]);
        engine.setLayerMix([
            { ...drums, gain: 0.25, sampleGains: { [kick.id]: 0.5 } },
            other,
        ]);
        expect(levels(mocks.gains)).toEqual([1, 1, 0.125, 0.25, 0.75]);
        engine.setMuted(true);
        expect(levels(mocks.gains)).toEqual([0.001, 1, 0.125, 0.25, 0.75]);
        engine.setMuted(false);
        expect(levels(mocks.gains)).toEqual([1, 1, 0.125, 0.25, 0.75]);

        const [[onPosition]] = mocks.transport.scheduleRepeat.mock.calls;

        onPosition(track.durationSeconds - track.fadeOutDuration / 2);
        expect(levels(mocks.gains)).toEqual([1, 0.5, 0.125, 0.25, 0.75]);

        engine.stop();

        for (const track of [drumKick, drumSnare, otherKick]) {
            expect(track.dispose).toHaveBeenCalledOnce();
        }
    });

    it("starts at the chosen offset after the scheduler lookahead so initial repeating events are not skipped", async () => {
        const engine = new AudioEngine();

        await engine.load(CompiledTrackFactory.build(), callbacks);

        expect(mocks.start).not.toHaveBeenCalled();

        engine.start(15);

        expect(mocks.start).toHaveBeenCalledExactlyOnceWith(0.1, 15);

        engine.stop();
    });

    it("waits for the audible Track end instead of transitioning during Tone lookahead", async () => {
        vi.useFakeTimers();

        const engine = new AudioEngine();

        await engine.load(CompiledTrackFactory.build(), callbacks);

        const [[onEnd]] = mocks.transport.schedule.mock.calls;

        onEnd(0.1005);
        await vi.advanceTimersByTimeAsync(100);

        expect(callbacks.onTrackEnd).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);

        expect(callbacks.onTrackEnd).toHaveBeenCalledOnce();

        engine.stop();
    });

    it("cancels a deferred Track end when stopped during Tone lookahead", async () => {
        vi.useFakeTimers();

        const engine = new AudioEngine();

        await engine.load(CompiledTrackFactory.build(), callbacks);

        const [[onEnd]] = mocks.transport.schedule.mock.calls;

        onEnd(0.1);
        engine.stop();
        await vi.advanceTimersByTimeAsync(100);

        expect(callbacks.onTrackEnd).not.toHaveBeenCalled();
    });

    it("releases ambience without an explicit stop, which Tone can reject", async () => {
        const engine = new AudioEngine();
        const track = CompiledTrackFactory.build({
            ambience: [{ fadeSeconds: 0, sampleId: "vinyl", volume: 1 }],
        });

        await engine.load(track, callbacks);
        engine.stop();

        expect(mocks.ambience.dispose).toHaveBeenCalledOnce();
        expect(mocks.gains[0].dispose).toHaveBeenCalledOnce();
    });

    it("clears only the events scheduled by this engine", async () => {
        mocks.schedule.mockReturnValueOnce([10, 11]);

        const engine = new AudioEngine();

        await engine.load(CompiledTrackFactory.build(), callbacks);
        engine.stop();
        expect(mocks.transport.clear.mock.calls.map(([id]) => id)).toEqual([
            10, 11, 1, 2,
        ]);

        const count = mocks.transport.clear.mock.calls.length;

        engine.stop();
        expect(mocks.transport.clear).toHaveBeenCalledTimes(count);
    });
});
