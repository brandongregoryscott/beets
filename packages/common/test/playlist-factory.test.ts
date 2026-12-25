import { describe, expect, it } from "vitest";
import { PlaylistFactory } from "../src/testing/index.js";

describe("PlaylistFactory", () => {
    it("preserves playlist order and repeats without sharing the override array", () => {
        const songIds = [
            "song00000000002",
            "song00000000001",
            "song00000000002",
        ];
        const playlist = PlaylistFactory.build({ songIds });

        expect(playlist.songIds).toEqual(songIds);
        playlist.songIds.pop();
        expect(songIds).toHaveLength(3);
    });
});
