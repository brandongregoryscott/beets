// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { describe, afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/test/render-hook";
import { SongStatsService } from "../services/song-stats-service";
import { useSongStats } from "./use-song-stats";

vi.mock("../services/song-stats-service", () => ({
    SongStatsService: {
        DEFAULT_STATS: { dislikes: 0, likes: 0, listens: 0, songId: "" },
        dislike: vi.fn(),
        getInteraction: vi.fn(),
        getStats: vi.fn(),
        like: vi.fn(),
        listen: vi.fn(),
        subscribe: vi.fn(),
    },
}));

const cleanups: (() => Promise<void>)[] = [];

const changes = new Map<string, () => void>();

const unsubscribes: ReturnType<typeof vi.fn>[] = [];

describe("useSongStats", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        changes.clear();
        unsubscribes.length = 0;

        vi.mocked(SongStatsService.getStats).mockImplementation(
            async (songId) => ({
                dislikes: 0,
                likes: 1,
                listens: 2,
                songId,
            })
        );

        vi.mocked(SongStatsService.getInteraction).mockReturnValue({
            disliked: false,
            lastListenAt: 0,
            liked: false,
        });
        vi.mocked(SongStatsService.listen).mockResolvedValue(undefined);
        vi.mocked(SongStatsService.like).mockResolvedValue(undefined);
        vi.mocked(SongStatsService.dislike).mockResolvedValue(undefined);

        vi.mocked(SongStatsService.subscribe).mockImplementation(
            (id, onChange) => {
                changes.set(id, onChange);

                const unsubscribe = vi.fn(() => {
                    changes.delete(id);
                });

                unsubscribes.push(unsubscribe);

                return unsubscribe;
            }
        );
    });

    afterEach(async () => {
        for (const cleanup of cleanups.splice(0)) {
            await cleanup();
        }
    });

    async function mount(songId: string | undefined = "first") {
        const client = new QueryClient({
            defaultOptions: {
                mutations: { retry: false },
                queries: { gcTime: 0, retry: false },
            },
        });
        const hook = await renderHook(useSongStats, songId, ({ children }) =>
            createElement(QueryClientProvider, { client }, children)
        );

        cleanups.push(async () => {
            await hook.unmount();
            client.clear();
        });

        return hook;
    }

    async function settled(assert: () => void) {
        await vi.waitFor(async () => {
            await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 0));
            });
            assert();
        });
    }

    it("listens once per selected track and cleans up subscriptions on switch and unmount", async () => {
        const hook = await mount();

        await settled(() => expect(hook.current.stats.songId).toBe("first"));
        expect(SongStatsService.listen).toHaveBeenCalledExactlyOnceWith(
            "first"
        );
        await hook.rerender("first");
        expect(SongStatsService.listen).toHaveBeenCalledTimes(1);
        await hook.rerender("second");
        await settled(() => expect(hook.current.stats.songId).toBe("second"));
        expect(unsubscribes[0]).toHaveBeenCalledOnce();
        expect(SongStatsService.listen).toHaveBeenLastCalledWith("second");
        await cleanups.pop()?.();
        expect(unsubscribes[1]).toHaveBeenCalledOnce();
        expect(changes.size).toBe(0);
    });

    it("invalidates and refetches the current snapshot after an SSE change", async () => {
        const hook = await mount();

        await settled(() => expect(hook.current.stats.likes).toBe(1));
        vi.mocked(SongStatsService.getStats).mockResolvedValueOnce({
            dislikes: 0,
            likes: 8,
            listens: 3,
            songId: "first",
        });
        await act(async () => {
            changes.get("first")?.();
        });
        await settled(() => expect(hook.current.stats.likes).toBe(8));
    });

    it("uses persisted feedback and does not submit it twice", async () => {
        vi.mocked(SongStatsService.getInteraction).mockReturnValue({
            disliked: false,
            lastListenAt: 0,
            liked: true,
        });

        const hook = await mount();

        expect(hook.current.liked).toBe(true);
        await act(async () => hook.current.handleLike());
        expect(SongStatsService.like).not.toHaveBeenCalled();
    });

    it.each(["like", "dislike"] as const)(
        "rolls back a failed optimistic %s and allows retry",
        async (action) => {
            const pending = Promise.withResolvers<void>();

            vi.mocked(SongStatsService[action]).mockReturnValueOnce(
                pending.promise
            );

            const hook = await mount();

            const selected = () =>
                action === "like" ? hook.current.liked : hook.current.disliked;

            const submit = () =>
                action === "like"
                    ? hook.current.handleLike()
                    : hook.current.handleDislike();

            await act(async () => submit());
            expect(selected()).toBe(true);
            await act(async () => {
                pending.reject(new Error("feedback refused"));
            });
            await settled(() => {
                expect(selected()).toBe(false);
                expect(hook.current.error).toBe("feedback refused");
            });
            await act(async () => submit());
            await settled(() => {
                expect(selected()).toBe(true);
                expect(hook.current.error).toBeUndefined();
            });
            expect(SongStatsService[action]).toHaveBeenCalledTimes(2);
        }
    );

    it("keeps an earlier interaction when another is added", async () => {
        const hook = await mount();

        await act(async () => hook.current.handleDislike());
        await act(async () => hook.current.handleLike());

        expect(hook.current.disliked).toBe(true);
        expect(hook.current.liked).toBe(true);
    });

    it("does not copy a late mutation failure onto a newly selected track", async () => {
        const pending = Promise.withResolvers<void>();

        vi.mocked(SongStatsService.like).mockReturnValueOnce(pending.promise);

        const hook = await mount();

        await act(async () => hook.current.handleLike());
        await hook.rerender("second");
        await act(async () => hook.current.handleDislike());
        await act(async () => {
            pending.reject(new Error("old track failed"));
        });
        await settled(() => {
            expect(hook.current.stats.songId).toBe("second");
            expect(hook.current.error).toBeUndefined();
        });
        expect(hook.current.disliked).toBe(true);
        expect(hook.current.liked).toBe(false);
    });

    it("does not contact the service without a selected track", async () => {
        const hook = await mount();

        await hook.rerender(undefined);
        vi.clearAllMocks();
        await act(async () => {
            hook.current.handleLike();
            hook.current.handleDislike();
        });
        expect(SongStatsService.like).not.toHaveBeenCalled();
        expect(SongStatsService.dislike).not.toHaveBeenCalled();
        expect(SongStatsService.subscribe).not.toHaveBeenCalled();
    });
});
