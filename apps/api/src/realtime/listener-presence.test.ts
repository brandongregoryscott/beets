import { describe, expect, it, vi } from "vitest";
import { ListenerPresence } from "./listener-presence.js";

describe("ListenerPresence", () => {
    it("counts each registration independently and releases membership exactly once", () => {
        const presence = new ListenerPresence();
        const sink = vi.fn();
        const leave = Array.from({ length: 100 }, () =>
            presence.join("boombap", sink)
        );
        const other = presence.join("lofi", vi.fn());

        expect(presence.count()).toEqual({ count: 101 });
        expect(presence.count("boombap")).toEqual({
            count: 100,
            station: "boombap",
        });

        for (const dispose of leave) {
            dispose();
            dispose();
        }

        expect(presence.count()).toEqual({ count: 1 });
        other();
        expect(presence.count()).toEqual({ count: 0 });
        expect(presence.count("boombap")).toEqual({
            count: 0,
            station: "boombap",
        });
    });
});
