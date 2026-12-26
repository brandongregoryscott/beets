import type { PreparedSample } from "@beets/common";
import * as Tone from "tone";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Player } from "@/audio/player";
import { SampleBuffers } from "@/audio/sample-buffers";

const mocks = vi.hoisted(() => ({
    disposed: 0,
    loaded: [] as string[],
}));

vi.mock("tone", () => {
    class ToneAudioBuffer {
        dispose(): void {
            mocks.disposed += 1;
        }

        async load(url: string): Promise<void> {
            mocks.loaded.push(url);
        }

        set(_buffer: unknown): void {}
    }

    return {
        getContext: () => ({ decodeAudioData: async () => ({}) }),
        ToneAudioBuffer,
    };
});

vi.mock("@/audio/audio-engine", () => ({
    AudioEngine: class {
        setMuted() {}

        stop() {}
    },
}));

vi.mock("@/audio/media-session-bridge", () => ({
    MediaSessionBridge: class {
        clear() {}

        setActions() {}
    },
}));

describe("SampleBuffers", () => {
    describe("buffer cache", () => {
        beforeEach(() => {
            mocks.loaded.length = 0;
            mocks.disposed = 0;
            SampleBuffers.clear();
            SampleBuffers.setLibrary({});
        });

        afterEach(() => {
            vi.unstubAllGlobals();
            SampleBuffers.clear();
        });

        it("preserves cached and in-flight audition buffers when another Player stops", async () => {
            await SampleBuffers.load([sample("lofi/kick")]);

            const cached = SampleBuffers.get("lofi/kick");
            const pending = Promise.withResolvers<void>();
            const load = vi
                .spyOn(Tone.ToneAudioBuffer.prototype, "load")
                .mockImplementationOnce(async () => {
                    await pending.promise;

                    return {} as Tone.ToneAudioBuffer;
                });
            const loading = SampleBuffers.load([sample("lofi/snare")]);

            new Player().stop();
            pending.resolve();
            await loading;

            expect(SampleBuffers.get("lofi/kick")).toBe(cached);
            expect(SampleBuffers.has("lofi/snare")).toBe(true);
            expect(mocks.disposed).toBe(0);
            load.mockRestore();
        });

        it.each([
            "/samples/sample000000001/audio",
            "https://api.example.com/samples/sample000000001/audio",
        ])("loads the resolved Express audio URL %s directly", async (file) => {
            const stored = { ...sample("sample000000001"), file };

            await SampleBuffers.load([stored]);
            expect(mocks.loaded).toEqual([file]);
            expect(SampleBuffers.has(stored.id)).toBe(true);
        });

        describe("load", () => {
            it("loads a sample and caches it", async () => {
                await SampleBuffers.load([sample("lofi/kick")]);

                expect(SampleBuffers.has("lofi/kick")).toBe(true);
                expect(mocks.loaded).toEqual(["/samples/lofi/kick/audio"]);
            });

            it("does not re-fetch a sample it already holds", async () => {
                await SampleBuffers.load([sample("lofi/kick")]);
                await SampleBuffers.load([sample("lofi/kick")]);

                expect(mocks.loaded).toHaveLength(1);
            });

            it("loads several samples in one pass", async () => {
                await SampleBuffers.load([
                    sample("lofi/kick"),
                    sample("lofi/snare"),
                ]);

                expect(mocks.loaded).toHaveLength(2);
            });

            it("leaves an unrequested sample uncached", async () => {
                await SampleBuffers.load([sample("lofi/kick")]);

                expect(SampleBuffers.get("lofi/snare")).toBeUndefined();
            });
        });

        describe("loadIds", () => {
            it("resolves ids through the registered library", async () => {
                SampleBuffers.setLibrary({ "lofi/kick": sample("lofi/kick") });

                await SampleBuffers.loadIds(["lofi/kick"]);

                expect(SampleBuffers.has("lofi/kick")).toBe(true);
            });

            it("fails rather than silently omitting a missing sample", async () => {
                SampleBuffers.setLibrary({ "lofi/kick": sample("lofi/kick") });

                const result = SampleBuffers.loadIds([
                    "lofi/kick",
                    "lofi/ghost",
                ]);

                await expect(result).rejects.toThrow("Missing sample");

                expect(mocks.loaded).toHaveLength(0);
                expect(SampleBuffers.has("lofi/ghost")).toBe(false);
            });

            it("fails when no library is registered", async () => {
                const result = SampleBuffers.loadIds(["lofi/kick"]);

                await expect(result).rejects.toThrow("Missing sample");

                expect(mocks.loaded).toEqual([]);
            });
        });

        describe("clear", () => {
            it("disposes every buffer it was holding", async () => {
                await SampleBuffers.load([
                    sample("lofi/kick"),
                    sample("lofi/snare"),
                ]);

                SampleBuffers.clear();

                expect(mocks.disposed).toBe(2);
                expect(SampleBuffers.has("lofi/kick")).toBe(false);
            });
        });
    });

    function sample(id: string): PreparedSample {
        return {
            bars: null,
            duration: 0.3,
            file: `/samples/${id}/audio`,
            fit: "one-shot",
            fitConfidence: 0.9,
            fitStrategy: "trim-fade",
            id,
            key: null,
            keyConfidence: 0,
            mode: null,
            tags: [],
            type: "one-shot",
        };
    }

    it("coalesces simultaneous and duplicate sample IDs into one load", async () => {
        SampleBuffers.clear();
        mocks.loaded.length = 0;

        const kick = sample("shared/kick");

        await Promise.all([
            SampleBuffers.load([kick, kick]),
            SampleBuffers.load([kick]),
        ]);
        expect(mocks.loaded).toHaveLength(1);
        SampleBuffers.clear();
    });

    it("shares failures and permits a later retry", async () => {
        SampleBuffers.clear();
        mocks.disposed = 0;

        const failure = new Error("download failed");
        const load = vi
            .spyOn(Tone.ToneAudioBuffer.prototype, "load")
            .mockRejectedValueOnce(failure);
        const kick = sample("retry/kick");
        const result = await Promise.allSettled([
            SampleBuffers.load([kick]),
            SampleBuffers.load([kick]),
        ]);

        expect(result).toEqual([
            { reason: failure, status: "rejected" },
            { reason: failure, status: "rejected" },
        ]);
        expect(load).toHaveBeenCalledOnce();
        expect(mocks.disposed).toBe(1);
        await SampleBuffers.load([kick]);
        expect(SampleBuffers.has(kick.id)).toBe(true);
        load.mockRestore();
        SampleBuffers.clear();
    });

    it("does not let a cleared load remove its newer in-flight replacement", async () => {
        SampleBuffers.clear();

        const old = Promise.withResolvers<void>();
        const current = Promise.withResolvers<void>();
        const load = vi
            .spyOn(Tone.ToneAudioBuffer.prototype, "load")
            .mockImplementationOnce(async function (
                this: Tone.ToneAudioBuffer
            ) {
                await old.promise;

                return this;
            })
            .mockImplementationOnce(async function (
                this: Tone.ToneAudioBuffer
            ) {
                await current.promise;

                return this;
            });
        const kick = sample("generation/kick");
        const first = SampleBuffers.load([kick]);

        SampleBuffers.clear();

        const second = SampleBuffers.load([kick]);

        old.resolve();
        await first;

        const third = SampleBuffers.load([kick]);

        expect(load).toHaveBeenCalledTimes(2);
        current.resolve();
        await Promise.all([second, third]);
        expect(SampleBuffers.has(kick.id)).toBe(true);
        load.mockRestore();
        SampleBuffers.clear();
    });
});
