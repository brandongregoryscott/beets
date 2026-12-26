import { describe, expect, it } from "vitest";
import { SongPlayback } from "../src/song-playback.js";
import {
    SongAmbienceFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "../src/testing/index.js";

const arrangedEvent = SongEventFactory.params({
    atBeat: 1.02,
    durationSeconds: 0.2,
    fadeInSeconds: 0.004,
    offsetSeconds: 0.1,
    playbackRate: 0.5,
});

const arrangedSong = SongFactory.params({
    definition: {
        ambience: [SongAmbienceFactory.build()],
        bpm: 120,
        fadeOutSeconds: 0.5,
        lengthBeats: 4,
    },
});

describe("SongPlayback.compile", () => {
    it("compiles the saved arrangement and mix without modifying it or choosing samples", () => {
        const input = arrangedSong.build({
            definition: {
                layers: [
                    SongLayerFactory.build({ events: [arrangedEvent.build()] }),
                ],
            },
        });
        const before = JSON.stringify(input);
        const playback = SongPlayback.compile(input);

        expect(JSON.stringify(input)).toBe(before);
        expect(playback.durationSeconds).toBe(2);
        expect(playback.sampleIds).toEqual(["sample000000001"]);
        expect(playback.triggers[0]).toMatchObject({
            duration: 0.2,
            offset: 0.1,
            rate: 0.5,
            time: 0.51,
            velocity: 0.4,
        });
        expect(playback.ambience[0].volume).toBe(0.2);
    });

    it("mixes samples within their own layer and preserves event velocity for live mixing", () => {
        const kick = arrangedEvent.build();
        const snare = arrangedEvent.build({
            id: "snare",
            sampleId: "sample000000002",
        });
        const drums = SongLayerFactory.build({
            events: [kick, snare],
            sampleGains: { [kick.sampleId]: 0, sample000000003: 0.4 },
        });
        const input = arrangedSong.build({
            definition: {
                layers: [
                    drums,
                    SongLayerFactory.build({
                        events: [arrangedEvent.build({ id: "second-kick" })],
                        gain: 0.25,
                        id: "other",
                        name: "Other drums",
                    }),
                ],
            },
        });
        const playback = SongPlayback.compile(input);

        expect(playback.triggers.map(({ velocity }) => velocity)).toEqual([
            0, 0.4, 0.2,
        ]);
        expect(playback.ambience[0].volume).toBe(0.2);
        expect(playback.sampleIds).toEqual([kick.sampleId, snare.sampleId]);

        const preview = SongPlayback.compile(input, { liveMix: true });

        expect(preview.triggers.map(({ velocity }) => velocity)).toEqual([
            0.8, 0.8, 0.8,
        ]);
        expect(preview.layerMix?.[0]?.sampleGains).toEqual(drums.sampleGains);
    });
});
