import { describe, expect, it } from "vitest";
import { optimisticFeedback } from "./use-song-stats";

describe("optimistic track feedback", () => {
    it("marks dislike without marking like", () => {
        expect(
            optimisticFeedback({ songId: undefined }, "track-a", "disliked")
        ).toEqual({ disliked: true, error: undefined, songId: "track-a" });
    });

    it("preserves another interaction on the same track and clears its error", () => {
        expect(
            optimisticFeedback(
                { disliked: true, error: "request failed", songId: "track-a" },
                "track-a",
                "liked"
            )
        ).toEqual({
            disliked: true,
            error: undefined,
            liked: true,
            songId: "track-a",
        });
    });

    it("does not copy another track's interaction", () => {
        expect(
            optimisticFeedback(
                { disliked: true, songId: "track-a" },
                "track-b",
                "liked"
            )
        ).toEqual({ error: undefined, liked: true, songId: "track-b" });
    });
});
