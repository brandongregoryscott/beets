import { compileTrack } from "@beets/common";
import { SampleFactory } from "@beets/common/testing";
import { describe, afterEach, expect, it } from "vitest";
import { config } from "@/config";
import { SongFactory } from "@/test/factories";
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

    it("preserves explicit playback values and can compile an already compiled track", () => {
        const track = songTrack(SongFactory.build(), [SampleFactory.build()], {
            liveMix: true,
        });
        const original = structuredClone(track);
        const compiled = compileTrack(track);

        expect(compiled).toEqual(original);
        expect(compileTrack(compiled)).toEqual(compiled);
        expect(compiled.assets).toBe(track.assets);
        expect(compiled.layerMix).toBe(track.layerMix);
        expect(track).toEqual(original);
    });
});
