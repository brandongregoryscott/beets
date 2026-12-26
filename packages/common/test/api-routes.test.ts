import { describe, expect, it } from "vitest";
import { ApiRoutes } from "../src/index.js";

describe("ApiRoutes", () => {
    it.each([
        ["track/a", "track%2Fa"],
        ["track?#&%", "track%3F%23%26%25"],
        ["😀 雨", "%F0%9F%98%80%20%E9%9B%A8"],
    ])("encodes the Song ID as one path segment: %s", (id, encoded) => {
        expect(ApiRoutes.songStats(id)).toBe(`/song-stats/${encoded}`);
        expect(ApiRoutes.songStatsEvents(id)).toBe(
            `/song-stats/${encoded}/events`
        );
        expect(ApiRoutes.songStatsFeedback(id, "like")).toBe(
            `/song-stats/${encoded}/like`
        );
    });

    it("keeps station values inside a single query parameter", () => {
        expect(ApiRoutes.listenerEvents("boom bap&other=yes")).toBe(
            "/listeners/events?station=boom%20bap%26other%3Dyes"
        );
        expect(ApiRoutes.listenerCount()).toBe("/listeners/count");
        expect(ApiRoutes.listenerCount("boombap")).toBe(
            "/listeners/count?station=boombap"
        );
    });
});
