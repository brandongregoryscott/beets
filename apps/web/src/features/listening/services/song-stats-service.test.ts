// @vitest-environment jsdom
import { describe, afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeEventSource } from "@/test/fake-event-source";
import type { SongStatsService } from "./song-stats-service";

let service: typeof SongStatsService;

let store: Record<string, string>;

describe("SongStatsService", () => {
    beforeEach(async () => {
        vi.resetModules();
        service = (await import("./song-stats-service")).SongStatsService;
        store = {};
        vi.stubGlobal("localStorage", {
            getItem: (key: string) => store[key] ?? null,
            setItem: (key: string, value: string) => {
                store[key] = value;
            },
        });
        vi.stubGlobal("fetch", vi.fn());
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("retains stored interaction history when writing", async () => {
        const interaction = {
            disliked: true,
            lastListenAt: Date.now(),
            liked: true,
        };

        store["beets:song-interactions"] = JSON.stringify({
            song: interaction,
        });

        expect(service.getInteraction("song")).toEqual(interaction);
        await service.like("song");
        await service.dislike("song");
        await service.listen("song");
        expect(fetch).not.toHaveBeenCalled();

        vi.mocked(fetch).mockResolvedValueOnce(new Response("{}"));
        await service.like("another-song");
        expect(JSON.parse(store["beets:song-interactions"]).song).toEqual(
            interaction
        );
    });

    it.each(["like", "dislike", "listen"] as const)(
        "does not persist a failed %s and allows retry",
        async (action) => {
            vi.mocked(fetch)
                .mockResolvedValueOnce(new Response("", { status: 429 }))
                .mockResolvedValueOnce(new Response("{}"));

            await expect(service[action]("track")).rejects.toThrow("429");

            const failed = service.getInteraction("track");

            await service[action]("track");

            const succeeded = service.getInteraction("track");

            expect(failed).toEqual({
                disliked: false,
                lastListenAt: 0,
                liked: false,
            });

            const interaction = {
                dislike: "disliked",
                like: "liked",
                listen: "lastListenAt",
            } as const;

            expect(succeeded[interaction[action]]).toBeTruthy();
            expect(fetch).toHaveBeenCalledTimes(2);
        }
    );

    it.each(["like", "dislike", "listen"] as const)(
        "coalesces simultaneous %s requests",
        async (action) => {
            const pending = Promise.withResolvers<Response>();

            vi.mocked(fetch).mockReturnValueOnce(pending.promise);

            const first = service[action]("shared");
            const second = service[action]("shared");

            pending.resolve(new Response("{}"));
            await Promise.all([first, second]);

            expect(fetch).toHaveBeenCalledTimes(1);
        }
    );

    it("reads stats through the custom API with an encoded song id", async () => {
        const stats = { dislikes: 1, likes: 2, listens: 3, songId: "track/a" };

        vi.mocked(fetch).mockResolvedValueOnce(Response.json(stats));

        const { signal } = new AbortController();

        await expect(service.getStats("track/a", signal)).resolves.toEqual(
            stats
        );
        expect(fetch).toHaveBeenCalledWith(
            expect.stringMatching(/\/song-stats\/track%2Fa$/),
            { signal }
        );
    });

    it("does not turn a failed stats read into zero counters", async () => {
        vi.mocked(fetch).mockResolvedValueOnce(
            new Response("", { status: 503 })
        );
        await expect(service.getStats("track")).rejects.toThrow("503");
    });

    it.each(["like", "dislike", "listen"] as const)(
        "retains committed %s when persistence fails and suppresses retries",
        async (action) => {
            vi.mocked(fetch).mockResolvedValue(new Response("{}"));

            vi.spyOn(localStorage, "setItem").mockImplementation(() => {
                throw new Error("QuotaExceededError");
            });

            await service[action]("track");

            const committed = service.getInteraction("track");

            await service[action]("track");

            expect(committed).toEqual({
                disliked: action === "dislike",
                lastListenAt: action === "listen" ? expect.any(Number) : 0,
                liked: action === "like",
            });
            expect(fetch).toHaveBeenCalledTimes(1);
        }
    );

    it("retains interactions when both storage reads and writes are blocked", async () => {
        vi.stubGlobal("localStorage", undefined);
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));

        await service.like("track");
        await service.like("track");

        const interaction = service.getInteraction("track");

        expect(interaction.liked).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each(["null", "[]", "true", "42", '"invalid"', "{"])(
        "ignores malformed store %s and allows feedback",
        async (raw) => {
            store["beets:song-interactions"] = raw;
            vi.mocked(fetch).mockResolvedValue(new Response("{}"));

            const before = service.getInteraction("track");

            await service.like("track");

            const after = service.getInteraction("track");

            expect(before).toEqual({
                disliked: false,
                lastListenAt: 0,
                liked: false,
            });
            expect(after.liked).toBe(true);
            expect(fetch).toHaveBeenCalledTimes(1);
        }
    );

    it("normalizes malformed records without discarding valid interactions", () => {
        store["beets:song-interactions"] = JSON.stringify({
            array: [],
            invalid: { disliked: "false", lastListenAt: -1, liked: 1 },
            missing: null,
            partial: { liked: true },
            valid: { disliked: true, lastListenAt: 123, liked: false },
        });

        const valid = service.getInteraction("valid");
        const partial = service.getInteraction("partial");
        const invalid = service.getInteraction("invalid");
        const missing = service.getInteraction("missing");
        const array = service.getInteraction("array");

        expect(valid).toEqual({
            disliked: true,
            lastListenAt: 123,
            liked: false,
        });
        expect(partial).toEqual({
            disliked: false,
            lastListenAt: 0,
            liked: true,
        });
        expect(invalid).toEqual({
            disliked: false,
            lastListenAt: 0,
            liked: false,
        });
        expect(missing).toEqual(invalid);
        expect(array).toEqual(invalid);
    });

    it.each(["constructor", "toString", "__proto__"])(
        "treats %s as a Song ID, not an inherited property",
        async (songId) => {
            vi.mocked(fetch).mockResolvedValue(new Response("{}"));

            const before = service.getInteraction(songId);

            await service.like(songId);

            const after = service.getInteraction(songId);

            await service.like(songId);

            expect(before).toEqual({
                disliked: false,
                lastListenAt: 0,
                liked: false,
            });
            expect(after).toEqual({
                disliked: false,
                lastListenAt: 0,
                liked: true,
            });
            expect(fetch).toHaveBeenCalledTimes(1);
        }
    );

    it("merges committed feedback with other tabs and persists it when storage recovers", async () => {
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));

        vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
            throw new Error("QuotaExceededError");
        });

        await service.like("track");
        store["beets:song-interactions"] = JSON.stringify({
            another: { liked: true },
            track: { disliked: false, lastListenAt: 123, liked: false },
        });
        await service.dislike("track");
        vi.resetModules();

        const reloaded = (await import("./song-stats-service"))
            .SongStatsService;
        const interaction = reloaded.getInteraction("track");
        const another = reloaded.getInteraction("another");

        expect(interaction).toEqual({
            disliked: true,
            lastListenAt: 123,
            liked: true,
        });
        expect(another.liked).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("retains the newer listen time when another tab overwrites storage", async () => {
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));
        vi.spyOn(Date, "now").mockReturnValue(1_000_000);

        await service.listen("track");
        store["beets:song-interactions"] = JSON.stringify({
            track: { lastListenAt: 1 },
        });
        await service.listen("track");

        const interaction = service.getInteraction("track");

        expect(interaction.lastListenAt).toBe(1_000_000);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("preserves a newer persisted listen when an older request finishes", async () => {
        const pending = Promise.withResolvers<Response>();

        vi.mocked(fetch).mockReturnValueOnce(pending.promise);
        vi.spyOn(Date, "now").mockReturnValue(1_000_000);

        const listening = service.listen("track");

        store["beets:song-interactions"] = JSON.stringify({
            track: { lastListenAt: 1_001_000 },
        });
        pending.resolve(new Response("{}"));
        await listening;

        const interaction = service.getInteraction("track");
        const persisted = JSON.parse(store["beets:song-interactions"]);

        expect(interaction.lastListenAt).toBe(1_001_000);
        expect(persisted.track.lastListenAt).toBe(1_001_000);
    });

    it("retains concurrent listen and like commits when storage is unavailable", async () => {
        vi.stubGlobal("localStorage", undefined);

        const listening = Promise.withResolvers<Response>();
        const liking = Promise.withResolvers<Response>();

        vi.mocked(fetch)
            .mockReturnValueOnce(listening.promise)
            .mockReturnValueOnce(liking.promise);

        const listen = service.listen("track");
        const like = service.like("track");

        liking.resolve(new Response("{}"));
        await like;
        listening.resolve(new Response("{}"));
        await listen;

        const interaction = service.getInteraction("track");

        expect(interaction).toEqual({
            disliked: false,
            lastListenAt: expect.any(Number),
            liked: true,
        });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("allows a new listen after the cooldown even without storage", async () => {
        vi.stubGlobal("localStorage", undefined);
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));

        const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);

        await service.listen("track");
        now.mockReturnValue(1_119_999);
        await service.listen("track");

        const duringCooldown = vi.mocked(fetch).mock.calls.length;

        now.mockReturnValue(1_120_000);
        await service.listen("track");

        expect(duringCooldown).toBe(1);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("allows retry after a network failure without remembering failed feedback", async () => {
        vi.stubGlobal("localStorage", undefined);
        vi.mocked(fetch)
            .mockRejectedValueOnce(new Error("Network unavailable"))
            .mockResolvedValueOnce(new Response("{}"));

        const failed = service.like("track");

        await expect(failed).rejects.toThrow("Network unavailable");

        const beforeRetry = service.getInteraction("track");

        await service.like("track");

        expect(beforeRetry.liked).toBe(false);
        expect(service.getInteraction("track").liked).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("does not expose mutable committed state to callers", async () => {
        vi.stubGlobal("localStorage", undefined);
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));
        await service.like("track");

        const interaction = service.getInteraction("track");

        interaction.liked = false;
        await service.like("track");

        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("bounds in-memory history to 100 records and retains the current track", async () => {
        vi.stubGlobal("localStorage", undefined);
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));

        for (let index = 0; index <= 100; index++) {
            await service.like(`track-${index}`);
        }

        const oldest = service.getInteraction("track-0");
        const next = service.getInteraction("track-1");
        const current = service.getInteraction("track-100");

        expect(oldest.liked).toBe(false);
        expect(next.liked).toBe(true);
        expect(current.liked).toBe(true);
    });

    it("rejects non-finite stored listen timestamps", async () => {
        store["beets:song-interactions"] = '{"track":{"lastListenAt":1e400}}';
        vi.mocked(fetch).mockResolvedValue(new Response("{}"));

        const before = service.getInteraction("track");

        await service.listen("track");

        expect(before.lastListenAt).toBe(0);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        null,
        [],
        true,
        {},
        { dislikes: 0, likes: "1", listens: 2, songId: "track" },
        { dislikes: 0, likes: -1, listens: 2, songId: "track" },
        { dislikes: 0, likes: 1.5, listens: 2, songId: "track" },
        { dislikes: 0, likes: 1, listens: 2, songId: "another-track" },
    ])("rejects malformed or mismatched stats payload %j", async (payload) => {
        vi.mocked(fetch).mockResolvedValueOnce(Response.json(payload));
        await expect(service.getStats("track")).rejects.toThrow(
            "Invalid song stats response"
        );
    });

    describe(".subscribe", () => {
        beforeEach(() => {
            FakeEventSource.instances = [];
            vi.stubGlobal("EventSource", FakeEventSource);
        });

        it("scopes track notifications without depending on database records", () => {
            const receive = vi.fn();
            const stop = service.subscribe("track/a", receive);
            const [source] = FakeEventSource.instances;

            expect(source.url).toMatch(/\/song-stats\/track%2Fa\/events$/);
            source.emit("song-stats", '{"songId":"other"}');
            source.emit("song-stats", '{"songId":"track/a"}');
            expect(receive).toHaveBeenCalledOnce();
            stop();
        });

        it.each([null, [], true, { songId: 1 }])(
            "ignores malformed track invalidations %j",
            (payload) => {
                const receive = vi.fn();
                const stop = service.subscribe("test", receive);

                FakeEventSource.instances[0].emit(
                    "song-stats",
                    JSON.stringify(payload)
                );
                expect(receive).not.toHaveBeenCalled();
                stop();
            }
        );
    });
});
