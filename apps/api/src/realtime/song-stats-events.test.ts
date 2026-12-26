import { describe, expect, it, vi } from "vitest";
import { SongStatsEvents } from "./song-stats-events.js";

describe("SongStatsEvents", () => {
    it("coalesces invalidations, scopes custom writes and drops removed watches", async () => {
        const events = new SongStatsEvents();
        const first = vi.fn();
        const second = vi.fn();
        const leave = events.watch("first", first);

        events.watch("second", second);
        first.mockClear();
        second.mockClear();

        events.invalidate("first");
        events.invalidate("first");
        await Promise.resolve();

        expect(first).toHaveBeenCalledTimes(1);
        expect(second).not.toHaveBeenCalled();
        events.invalidate("first");
        events.invalidate("second");
        leave();
        await Promise.resolve();
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledOnce();
    });
});
