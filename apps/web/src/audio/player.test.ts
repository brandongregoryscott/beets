import * as Tone from "tone";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Player } from "@/audio/player";
import { CompiledTrackFactory } from "@/test/factories";

/**
 * Tiny non-zero gain the AudioEngine uses when muted, kept in sync with
 * AudioEngine's private MUTED_GAIN constant.
 */
const MUTED_GAIN = 0.001;

const mocks = vi.hoisted(() => ({
    gains: [] as { gain: { value: number } }[],
    load: vi.fn(async (_ids: string[]): Promise<void> => undefined),
    positionUpdate: undefined as ((time: number) => void) | undefined,
    scheduled: [] as { callback: (time: number) => void; time: unknown }[],
    transportStartCount: 0,
    unlock: vi.fn(async (): Promise<void> => undefined),
}));

vi.mock("tone", () => {
    class Gain {
        gain = { value: 1 };

        constructor() {
            mocks.gains.push(this);
        }

        chain() {
            return this;
        }

        connect() {
            return this;
        }

        disconnect() {
            return this;
        }

        dispose() {
            return this;
        }
    }

    const Transport = {
        bpm: { value: 0 },
        clear: () => undefined,
        getSecondsAtTime: (time: number) => time,
        schedule: (callback: (time: number) => void, time: unknown) => {
            mocks.scheduled.push({ callback, time });

            return 0;
        },
        scheduleRepeat: (update: (time: number) => void) => {
            mocks.positionUpdate = update;

            return 0;
        },
        seconds: 0,
        start: (_time?: number, offset?: number) => {
            Transport.seconds = offset ?? 0;
            mocks.transportStartCount += 1;
        },
        stop: () => undefined,
        swing: 0,
    };

    return {
        Destination: {},
        Gain,
        gainToDb: (value: number) => value,
        getContext: () => ({ isOffline: false }),
        immediate: () => Date.now() / 1000,
        loaded: async () => undefined,
        now: () => Date.now() / 1000 + 0.1,
        start: mocks.unlock,
        Transport,
    };
});

vi.mock("@/audio/sample-buffers", () => ({
    SampleBuffers: {
        clear: () => undefined,
        get: () => undefined,
        loadIds: mocks.load,
        setLibrary: () => undefined,
    },
}));

vi.mock("@/audio/trigger-engine", () => ({
    TriggerEngine: {
        schedule: () => [],
    },
}));

describe("Player", () => {
    beforeEach(() => {
        mocks.load.mockReset().mockResolvedValue(undefined);
        mocks.unlock.mockReset().mockResolvedValue(undefined);
        mocks.scheduled.length = 0;
        mocks.gains.length = 0;
        mocks.transportStartCount = 0;
    });

    describe("Player", () => {
        describe("playOnly", () => {
            it("plays the track it was given", async () => {
                const player = new Player(testStationSource());

                void player.playOnly(
                    CompiledTrackFactory.build({ id: "first" })
                );
                await waitForTransportStart();

                expect(player.currentTrack?.id).toBe("first");
            });

            /**
             * The sequencer previews the same slot repeatedly, which
             * initAtTrackTime refuses.
             */
            it("reloads when the track changes but the position does not", async () => {
                const player = new Player(testStationSource());

                void player.playOnly(
                    CompiledTrackFactory.build({ id: "before" })
                );
                await waitForTransportStart();
                void player.playOnly(
                    CompiledTrackFactory.build({ id: "after" })
                );

                expect(player.currentTrack?.id).toBe("after");
            });

            it("leaves nothing of the previous preview queued", async () => {
                const player = new Player(testStationSource());

                player.addToPlaylist(CompiledTrackFactory.build({ id: "old" }));

                void player.playOnly(CompiledTrackFactory.build({ id: "new" }));
                await waitForTransportStart();

                expect(player.currentTrack?.id).toBe("new");
            });

            it("keeps playing from the latest offset when seeks overlap", async () => {
                const player = new Player();
                const track = CompiledTrackFactory.build();

                await player.playOnly(track);
                player.resume();

                const pending = Promise.withResolvers<void>();

                mocks.load.mockClear().mockReturnValueOnce(pending.promise);

                const first = player.playOnly(track, 3);

                await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());
                await player.playOnly(track, 6);
                pending.resolve();
                await first;

                expect(player.getSnapshot()).toMatchObject({
                    isPlaying: true,
                    positionSeconds: 6,
                });
                expect(Tone.Transport.seconds).toBe(6);
                expect(mocks.transportStartCount).toBe(2);
                expect(mocks.gains.at(-2)?.gain.value).toBe(1);
                player.stop();
            });

            it("keeps the latest preview mix through seeking and looping", async () => {
                vi.useFakeTimers();

                const player = new Player();
                const initialMix = [{ gain: 0.5, id: "drums" }];
                const editedMix = [
                    { gain: 0.25, id: "drums", sampleGains: { kick: 0.4 } },
                ];

                await player.playOnly(
                    CompiledTrackFactory.build({ layerMix: initialMix })
                );
                player.setLayerMix(editedMix);

                const track = player.currentTrack;

                if (track == null) {
                    throw new Error("Missing preview track");
                }

                await player.playOnly(track, 3);
                expect(Tone.Transport.seconds).toBe(3);
                expect(player.currentTrack?.layerMix).toEqual(editedMix);
                mocks.scheduled.at(-1)?.callback(Tone.immediate());
                await vi.runAllTimersAsync();

                expect(mocks.transportStartCount).toBe(3);
                expect(player.currentTrack?.layerMix).toEqual(editedMix);
                player.stop();
            });
        });

        describe("initAtTrackTime", () => {
            it("waits for sample preparation before resolving", async () => {
                const pending = Promise.withResolvers<void>();

                mocks.load.mockReturnValueOnce(pending.promise);

                const player = new Player(testStationSource());

                player.addToPlaylist(CompiledTrackFactory.build());

                const completed = vi.fn();
                const preparation = player
                    .initAtTrackTime(0, 0)
                    .then(completed);

                await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());
                expect(completed).not.toHaveBeenCalled();
                pending.resolve();
                await preparation;

                expect(completed).toHaveBeenCalledOnce();
                expect(mocks.transportStartCount).toBe(1);
                player.stop();
            });

            it("shares pending initialization for the selected index without seeking it", async () => {
                const pending = Promise.withResolvers<void>();

                mocks.load.mockReturnValueOnce(pending.promise);

                const player = new Player(testStationSource());

                player.addToPlaylist(CompiledTrackFactory.build());

                const first = player.initAtTrackTime(0, 3);
                const repeated = player.initAtTrackTime(0, 99);

                expect(repeated).toBe(first);
                expect(mocks.transportStartCount).toBe(0);
                pending.resolve();
                await repeated;
                expect(Tone.Transport.seconds).toBe(3);
                expect(mocks.load).toHaveBeenCalledOnce();
                player.stop();
            });

            it("leaves audio muted when a track loads before the user presses play", async () => {
                const player = new Player(testStationSource());

                player.addToPlaylist(CompiledTrackFactory.build());

                void player.initAtTrackTime(0, 0);
                await waitForTransportStart();

                expect(player.isPlaying).toBe(false);
                expect(mocks.gains[0].gain.value).toBe(MUTED_GAIN);
            });

            it("unmutes audio once resumed", async () => {
                const player = new Player(testStationSource());

                player.addToPlaylist(CompiledTrackFactory.build());

                void player.initAtTrackTime(0, 0);
                await waitForTransportStart();
                player.resume();

                expect(player.isPlaying).toBe(true);
                expect(mocks.gains[0].gain.value).toBe(1);
            });
        });
    });

    /**
     * AudioEngine.load() is async and not awaited by the Player, so wait until it
     * reaches the point where it starts the transport and applies the gain.
     */
    async function waitForTransportStart() {
        await vi.waitFor(() =>
            expect(mocks.transportStartCount).toBeGreaterThan(0)
        );
    }

    it("publishes transport position while muted and unsubscribes cleanly", async () => {
        const player = new Player(testStationSource());
        const listener = vi.fn();
        const unsubscribe = player.subscribe(() =>
            listener(player.getSnapshot())
        );

        void player.playOnly(CompiledTrackFactory.build());
        await waitForTransportStart();

        player.pause();
        listener.mockClear();
        mocks.positionUpdate?.(12.5);
        unsubscribe();
        mocks.positionUpdate?.(13);

        expect(player.isPlaying).toBe(false);
        expect(listener).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ positionSeconds: 12.5 })
        );

        player.stop();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    describe("live Station playback", () => {
        function stationAt(seconds: number) {
            const now = vi.fn(() => EPOCH_MS + seconds * 1000);
            const player = new Player(testStationSource(now));

            ["first", "second", "third"].forEach((id) =>
                player.addToPlaylist(
                    CompiledTrackFactory.build({
                        bpm: 60,
                        id,
                        numMeasures: 10,
                        sampleIds: [id],
                    })
                )
            );

            return { now, player };
        }

        it("uses the live offset after delayed Sample loading", async () => {
            const { now, player } = stationAt(10);

            mocks.load.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 15000);
            });

            await player.startStation();

            expect(Tone.Transport.seconds).toBe(15);
            expect(player.currentTrack?.id).toBe("first");
            expect(player.isPlaying).toBe(false);
            expect(mocks.gains.at(-2)?.gain.value).toBe(MUTED_GAIN);

            player.stop();
        });

        it("rechecks the live position after waiting for audio unlock", async () => {
            const { now, player } = stationAt(10);

            mocks.unlock.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 17000);
            });

            await player.startStation();

            expect(Tone.Transport.seconds).toBe(17);

            player.stop();
        });

        it("skips Tracks that ended during loading without starting stale audio", async () => {
            const { now, player } = stationAt(38);

            mocks.load.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 85000);
            });

            await player.startStation();

            expect(mocks.load.mock.calls.map(([ids]) => ids)).toEqual([
                ["first"],
                ["third"],
            ]);
            expect(player.currentTrack?.id).toBe("third");
            expect(Tone.Transport.seconds).toBe(5);
            expect(mocks.transportStartCount).toBe(1);

            player.stop();
        });

        it("resolves transitions against the clock rather than accumulating callback and load delay", async () => {
            vi.useFakeTimers();

            const { now, player } = stationAt(10);

            await player.startStation();
            player.resume();
            now.mockReturnValue(EPOCH_MS + 43000);

            mocks.load.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 47000);
            });

            mocks.scheduled[0].callback(Tone.immediate());
            await vi.runAllTimersAsync();

            expect(player.currentTrack?.id).toBe("second");
            expect(Tone.Transport.seconds).toBe(7);
            expect(player.isPlaying).toBe(true);
            expect(mocks.gains.at(-2)?.gain.value).toBe(1);

            player.stop();
        });

        it("wraps to the current cycle position when loading passes the playlist end", async () => {
            const { now, player } = stationAt(118);

            mocks.load.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 125000);
            });

            await player.startStation();

            expect(player.currentTrack?.id).toBe("first");
            expect(Tone.Transport.seconds).toBe(5);

            player.stop();
        });

        it("cancels pending Station loading on stop", async () => {
            const { player } = stationAt(10);
            const pending = Promise.withResolvers<void>();

            mocks.load.mockReturnValueOnce(pending.promise);

            const playing = player.startStation();

            await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());
            player.stop();
            pending.resolve();
            await playing;

            expect(mocks.transportStartCount).toBe(0);
        });

        it("keeps preview offsets explicit even when loading takes time", async () => {
            const { now, player } = stationAt(10);

            mocks.load.mockImplementationOnce(async () => {
                now.mockReturnValue(EPOCH_MS + 25000);
            });

            await player.playOnly(CompiledTrackFactory.build(), 3);

            expect(Tone.Transport.seconds).toBe(3);

            player.stop();
        });
    });

    it("does not let a late Station load replace an explicit preview", async () => {
        vi.spyOn(Date, "now").mockReturnValue(EPOCH_MS + 10000);

        const player = new Player(testStationSource());

        player.addToPlaylist(
            CompiledTrackFactory.build({
                id: "station",
                sampleIds: ["station"],
            })
        );

        const pending = Promise.withResolvers<void>();

        mocks.load.mockReturnValueOnce(pending.promise);

        const station = player.startStation();

        await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());
        await player.playOnly(CompiledTrackFactory.build({ id: "preview" }), 4);
        pending.resolve();
        await station;

        expect(player.currentTrack?.id).toBe("preview");
        expect(Tone.Transport.seconds).toBe(4);
        expect(mocks.transportStartCount).toBe(1);

        player.stop();
    });

    it("reports Station loading failure and leaves audio stopped", async () => {
        const player = new Player(testStationSource());

        player.addToPlaylist(CompiledTrackFactory.build());

        const failure = new Error("Sample download failed");

        mocks.load.mockRejectedValueOnce(failure);
        player.resume();
        await player.startStation();

        expect(player.getSnapshot().error).toBe(failure);
        expect(player.isPlaying).toBe(false);
        expect(mocks.transportStartCount).toBe(0);

        player.stop();
    });

    it("transfers live playback ownership and ignores inactive Player teardown", async () => {
        const first = new Player(testStationSource());

        await first.playOnly(
            CompiledTrackFactory.build({ bpm: 90, id: "first" })
        );
        first.resume();

        const second = new Player(testStationSource());

        await second.playOnly(
            CompiledTrackFactory.build({ bpm: 120, id: "second" })
        );
        second.resume();
        expect(first.isPlaying).toBe(false);

        const stop = vi.spyOn(Tone.Transport, "stop");
        const clear = vi.spyOn(Tone.Transport, "clear");

        first.stop();
        new Player(testStationSource()).stop();
        expect(stop).not.toHaveBeenCalled();
        expect(clear).not.toHaveBeenCalled();
        expect(second.isPlaying).toBe(true);
        expect(Tone.Transport.bpm.value).toBe(120);
        second.stop();
        expect(stop).toHaveBeenCalledOnce();
        expect(clear).toHaveBeenCalled();
    });

    it("publishes consistent snapshots to independent observers", async () => {
        const player = new Player(testStationSource());

        expect(player.getSnapshot()).toBe(player.getSnapshot());

        const first = vi.fn();
        const second = vi.fn();
        const detachFirst = player.subscribe(first);

        player.subscribe(second);

        const track = CompiledTrackFactory.build();

        await player.playOnly(track, 3);
        expect(player.getSnapshot()).toMatchObject({
            isPlaying: false,
            positionSeconds: 3,
            track,
        });
        first.mockClear();
        second.mockClear();
        detachFirst();
        player.resume();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledOnce();
        expect(player.getSnapshot().isPlaying).toBe(true);
        player.stop();
    });

    it.each(["pause", "stop"] as const)(
        "cancels a pending user toggle on %s",
        async (action) => {
            const player = new Player(testStationSource());
            const pending = Promise.withResolvers<void>();

            mocks.unlock.mockReturnValueOnce(pending.promise);

            const toggled = player.toggle();

            player[action]();
            pending.resolve();
            await toggled;
            expect(player.isPlaying).toBe(false);
            player.stop();
        }
    );

    it("shares Station preparation with repeated starts", async () => {
        const player = new Player(testStationSource());
        const pending = Promise.withResolvers<void>();

        mocks.load.mockReturnValueOnce(pending.promise);
        player.addToPlaylist(CompiledTrackFactory.build());

        const first = player.startStation();
        const second = player.startStation();

        pending.resolve();
        await second;

        expect(second).toBe(first);
        expect(mocks.load).toHaveBeenCalledOnce();
        expect(mocks.transportStartCount).toBe(1);
        player.stop();
    });

    const EPOCH_MS = 1_700_000_000_000;

    /** Simulated API responses, intentionally independent of the browser wall clock. */
    function testStationSource(now = () => EPOCH_MS + 10_000) {
        return {
            nowMs: now,
            resolve: vi.fn(async () => {
                const seconds = (now() - EPOCH_MS) / 1000;

                return {
                    offsetSeconds: seconds % 40,
                    startsAtMs: EPOCH_MS + Math.floor(seconds / 40) * 40_000,
                    trackIndex: Math.floor(seconds / 40) % 3,
                };
            }),
        };
    }

    it("reloads the same Song when loading crossed into its next playlist occurrence", async () => {
        const source = testStationSource();
        const first = {
            offsetSeconds: 39,
            startsAtMs: EPOCH_MS,
            trackIndex: 0,
        };
        const next = {
            offsetSeconds: 2,
            startsAtMs: EPOCH_MS + 40_000,
            trackIndex: 0,
        };

        source.resolve.mockResolvedValueOnce(first).mockResolvedValue(next);

        const player = new Player(source);

        player.addToPlaylist(
            CompiledTrackFactory.build({ durationSeconds: 40 })
        );
        await player.startStation();
        expect(mocks.load).toHaveBeenCalledTimes(2);
        expect(mocks.transportStartCount).toBe(1);
        expect(Tone.Transport.seconds).toBe(2);
        player.stop();
    });

    it("surfaces API timing failures and can retry without falling back to browser time", async () => {
        const source = testStationSource();

        source.resolve.mockRejectedValueOnce(
            new Error("Station API unavailable")
        );

        const player = new Player(source);

        player.addToPlaylist(CompiledTrackFactory.build());
        await player.startStation();
        expect(player.getSnapshot().error?.message).toBe(
            "Station API unavailable"
        );
        expect(mocks.transportStartCount).toBe(0);
        await player.startStation();
        expect(player.getSnapshot().error).toBeUndefined();
        expect(Tone.Transport.seconds).toBe(10);
        player.stop();
    });

    it("reloads a failed track on retry instead of unmuting silence", async () => {
        const player = new Player();

        mocks.load.mockRejectedValueOnce(new Error("sample unavailable"));
        player.addToPlaylist(CompiledTrackFactory.build());
        await player.initAtTrackTime(0, 0);
        expect(player.getSnapshot().error?.message).toBe("sample unavailable");
        expect(mocks.transportStartCount).toBe(0);

        await player.toggle();

        expect(mocks.load).toHaveBeenCalledTimes(2);
        expect(mocks.transportStartCount).toBe(1);
        expect(player.getSnapshot()).toMatchObject({
            error: undefined,
            isPlaying: true,
        });
        player.stop();
    });

    it("ignores a late timing response after stop", async () => {
        const source = testStationSource();
        const pending = Promise.withResolvers<{
            offsetSeconds: number;
            startsAtMs: number;
            trackIndex: number;
        }>();

        source.resolve.mockReturnValueOnce(pending.promise);

        const player = new Player(source);

        player.addToPlaylist(CompiledTrackFactory.build());

        const preparation = player.startStation();

        player.stop();
        pending.resolve({
            offsetSeconds: 2,
            startsAtMs: EPOCH_MS,
            trackIndex: 0,
        });
        await preparation;
        expect(mocks.load).not.toHaveBeenCalled();
        expect(mocks.transportStartCount).toBe(0);
    });

    it.each(["missing", "rejects"] as const)(
        "keeps publishing playback progress when the browser position API %s",
        async (support) => {
            vi.stubGlobal("MediaMetadata", class {});

            const mediaSession = {
                metadata: null,
                playbackState: "none",
                setActionHandler: vi.fn(),
                ...(support === "rejects"
                    ? {
                          setPositionState: vi.fn(() => {
                              throw new Error("Position state unavailable");
                          }),
                      }
                    : {}),
            };

            vi.stubGlobal("navigator", { mediaSession });

            const player = new Player();

            try {
                await player.playOnly(CompiledTrackFactory.build());
                player.resume();

                const listener = vi.fn();

                player.subscribe(listener);
                expect(() => mocks.positionUpdate?.(3)).not.toThrow();
                expect(player.getSnapshot()).toMatchObject({
                    isPlaying: true,
                    positionSeconds: 3,
                });
                expect(listener).toHaveBeenCalledOnce();
                expect(() => mocks.positionUpdate?.(4)).not.toThrow();
                expect(player.getSnapshot().positionSeconds).toBe(4);
            } finally {
                vi.unstubAllGlobals();
                player.stop();
            }
        }
    );
});
