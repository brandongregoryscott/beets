import { SampleFactory, SongFactory } from "@beets/common/testing";
import { describe, afterEach, expect, it } from "vitest";
import { config } from "@/config";
import { songTrack } from "./song-track";

const originalOrigin = config.API_URL;

describe("songTrack", () => {
    afterEach(() => {
        config.API_URL = originalOrigin;
    });

    it("resolves sample audio paths against the Express origin rather than the website or PocketBase", () => {
        config.API_URL = "https://api.example.test";

        const sample = SampleFactory.build();
        const track = songTrack(SongFactory.build(), [sample]);

        expect(track.assets?.[sample.id].file).toBe(
            `https://api.example.test/samples/${sample.id}/audio`
        );
    });

    it("keeps same-origin API paths intact when the API origin is empty", () => {
        config.API_URL = "";

        const sample = SampleFactory.build();
        const track = songTrack(SongFactory.build(), [sample]);

        expect(track.assets?.[sample.id].file).toBe(
            `/samples/${sample.id}/audio`
        );
    });
});
