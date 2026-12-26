import { describe, expect, it } from "vitest";
import { SongDocument } from "../src/song-document.js";
import {
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
    SongSectionFactory,
} from "../src/testing/index.js";

describe("SongDocument.parse", () => {
    it.each([
        null,
        [],
        { invalid: 0.5 },
        { sample000000001: "0.5" },
        { sample000000001: -1 },
        { sample000000001: 1.1 },
        { sample000000001: NaN },
    ])("rejects an invalid sample gain map (%j)", (sampleGains) => {
        const song = SongFactory.build();
        const layer = SongLayerFactory.build();
        const input = {
            ...song,
            definition: {
                ...song.definition,
                layers: [{ ...layer, sampleGains }],
            },
        };

        expect(() => SongDocument.parse(input)).toThrow(
            "Invalid song sample gain"
        );
    });

    it("rejects an unknown schema version", () => {
        const song = SongFactory.build();
        const input = {
            ...song,
            definition: { ...song.definition, schemaVersion: 2 },
        };

        expect(() => SongDocument.parse(input)).toThrow(
            "unsupported schema version"
        );
    });

    it("rejects duplicate event IDs", () => {
        const events = SongEventFactory.buildList(2, { id: "duplicate-event" });
        const song = SongFactory.build({
            definition: { layers: [SongLayerFactory.build({ events })] },
        });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song event"
        );
    });

    it("rejects duplicate layer IDs", () => {
        const layers = SongLayerFactory.buildList(2, { id: "duplicate-layer" });
        const song = SongFactory.build({ definition: { layers } });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song layer"
        );
    });

    it("rejects an event at the end of the song", () => {
        const lengthBeats = 8;
        const event = SongEventFactory.build({ atBeat: lengthBeats });
        const song = SongFactory.build({
            definition: {
                layers: [SongLayerFactory.build({ events: [event] })],
                lengthBeats,
            },
        });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song event"
        );
    });

    it("rejects a negative source offset", () => {
        const event = SongEventFactory.build({ offsetSeconds: -1 });
        const song = SongFactory.build({
            definition: {
                layers: [SongLayerFactory.build({ events: [event] })],
            },
        });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song event"
        );
    });

    it("rejects an invalid event sample ID", () => {
        const event = SongEventFactory.build({ sampleId: "frozen/file.mp3" });
        const song = SongFactory.build({
            definition: {
                layers: [SongLayerFactory.build({ events: [event] })],
            },
        });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song event"
        );
    });

    it("rejects an invalid layer gain", () => {
        const song = SongFactory.build({
            definition: { layers: [SongLayerFactory.build({ gain: 2 })] },
        });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid or duplicate song layer"
        );
    });

    it("rejects a nonfinite tempo", () => {
        const song = SongFactory.build({ definition: { bpm: Infinity } });

        expect(() => SongDocument.parse(song)).toThrow(
            "Invalid song definition"
        );
    });

    it("rejects a section extending past the end of the song", () => {
        const lengthBeats = 8;
        const section = SongSectionFactory.build({ lengthBeats, startBeat: 1 });
        const song = SongFactory.build({
            definition: { lengthBeats, sections: [section] },
        });

        expect(() => SongDocument.parse(song)).toThrow("Invalid song section");
    });
});
