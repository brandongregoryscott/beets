import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaSessionBridge } from "@/audio/media-session-bridge";
import { CompiledTrackFactory } from "@/test/factories";

describe("MediaSessionBridge", () => {
    let setPositionStateSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        setPositionStateSpy = vi.fn();

        type ConstructorInit = { artist: string; title: string };

        vi.stubGlobal(
            "MediaMetadata",
            class {
                artist: string = "";

                title: string = "";

                constructor(init: ConstructorInit) {
                    this.artist = init.artist;
                    this.title = init.title;
                }
            }
        );

        Object.defineProperty(navigator, "mediaSession", {
            configurable: true,
            value: {
                metadata: null as { artist: string; title: string } | null,
                setPositionState: setPositionStateSpy,
            },
            writable: true,
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe("setTrack", () => {
        it("sets metadata with track title and artist", () => {
            const bridge = new MediaSessionBridge();
            const track = CompiledTrackFactory.build({ title: "dreamy café" });

            bridge.setTrack(track);

            const { metadata } = navigator.mediaSession as {
                metadata: { artist: string; title: string } | null;
            };

            expect(metadata).not.toBeNull();
            expect(metadata?.title).toBe("dreamy café");
            expect(metadata?.artist).toBe("beets");
        });

        it("does not throw when mediaSession is absent", () => {
            const bridge = new MediaSessionBridge();
            const track = CompiledTrackFactory.build();

            // Remove mediaSession from navigator entirely so "in" check returns false
            const original = navigator.mediaSession;

            delete (navigator as unknown as Record<string, unknown>)
                .mediaSession;

            expect(() => bridge.setTrack(track)).not.toThrow();

            // Restore
            Object.defineProperty(navigator, "mediaSession", {
                configurable: true,
                value: original,
                writable: true,
            });
        });
    });

    it.each(["missing", "rejects"] as const)(
        "clears the session even when the browser position API %s",
        (support) => {
            Object.defineProperty(navigator.mediaSession, "setPositionState", {
                configurable: true,
                value:
                    support === "missing"
                        ? undefined
                        : vi.fn(() => {
                              throw new Error("Position state unavailable");
                          }),
            });

            const bridge = new MediaSessionBridge();

            expect(() => bridge.clear()).not.toThrow();
            expect(navigator.mediaSession.metadata).toBeNull();
            expect(navigator.mediaSession.playbackState).toBe("none");
        }
    );

    describe("clear", () => {
        it("clears metadata and position state", () => {
            const bridge = new MediaSessionBridge();

            bridge.clear();

            expect(setPositionStateSpy).toHaveBeenCalledWith(undefined);
        });

        it("does not throw when mediaSession is absent", () => {
            const bridge = new MediaSessionBridge();

            // Remove mediaSession from navigator entirely so "in" check returns false
            const original = navigator.mediaSession;

            delete (navigator as unknown as Record<string, unknown>)
                .mediaSession;

            expect(() => bridge.clear()).not.toThrow();

            // Restore
            Object.defineProperty(navigator, "mediaSession", {
                configurable: true,
                value: original,
                writable: true,
            });
        });
    });

    describe("updatePosition", () => {
        it("calls setPositionState with clamped values", () => {
            const bridge = new MediaSessionBridge();
            const track = CompiledTrackFactory.build({
                bpm: 80,
                numMeasures: 4,
            });

            bridge.updatePosition(5, track);

            expect(setPositionStateSpy).toHaveBeenCalledWith({
                duration: expect.any(Number) as number,
                position: 5,
            });
        });

        it("clamps position to 0 on negative input", () => {
            const bridge = new MediaSessionBridge();
            const track = CompiledTrackFactory.build();

            bridge.updatePosition(-10, track);

            const call = setPositionStateSpy.mock.calls[0]?.[0] as
                { position: number } | undefined;

            expect(call?.position).toBe(0);
        });
    });
});
