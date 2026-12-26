import { describe, expect, it } from "vitest";
import type { Track } from "./track.js";
import {
    SongAmbienceFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "../testing/index.js";
import { TrackCompiler } from "./track-compiler.js";

const trackFactory = {
    build(overrides: Partial<Track> = {}): Track {
        return {
            ambience: [],
            bpm: 80,
            fadeOutDuration: 10,
            id: "test-track",
            key: "C",
            mode: "major",
            numMeasures: 4,
            sampleIds: [],
            swing: 0,
            title: "Test",
            triggers: [],
            ...overrides,
        };
    },
};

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

describe("TrackCompiler", () => {
    describe("compile", () => {
        it("requires an event's layer before it can become a playback trigger", () => {
            const track = trackFactory.build({
                triggers: [
                    { offset: 0, sampleId: "kick", time: 0, velocity: 1 },
                ],
            });

            const result = () => TrackCompiler.compile(track);

            expect(result).toThrow("Cannot compile a trigger without a layer");
        });

        it("compiles pattern edits through the same playback contract without changing the input", () => {
            const bass = [
                {
                    duration: 0.25,
                    layer: "bass",
                    offset: 0.1,
                    sampleId: "shared",
                    time: "1:0:0",
                    transpose: 12,
                    velocity: 1,
                },
            ];
            const drums = [
                {
                    layer: "drums",
                    offset: 0,
                    sampleId: "shared",
                    time: "0:0:1",
                    velocity: 1,
                },
            ];
            const track = trackFactory.build({
                ambience: [{ sampleId: "bed", volume: 0.1 }],
                bpm: 60,
                sampleIds: ["shared", "bed"],
                swing: 0.5,
                triggers: [...bass, ...drums],
            });
            const original = JSON.stringify(track);

            const compiled = TrackCompiler.compile(track);

            expect(JSON.stringify(track)).toBe(original);
            expect(compiled.triggers.map((trigger) => trigger.layer)).toEqual([
                "drums",
                "bass",
            ]);
            expect(compiled.triggers[0].time).toBeCloseTo(0.25 + 0.5 / 6);
            expect(compiled.triggers[1]).toMatchObject({
                fadeIn: 0.004,
                fadeOut: 0.012,
                time: 4,
                transpose: 0,
            });
            expect(compiled.triggers[1].rate).toBeCloseTo(2);
            expect(compiled.ambience[0].fadeSeconds).toBe(0.5);
            expect(compiled.swing).toBe(0);
        });

        it("preserves explicit playback values and can compile an already compiled track", () => {
            const track = {
                ...TrackCompiler.compileSong(SongFactory.build(), {
                    liveMix: true,
                }),
                assets: {},
            };
            const original = structuredClone(track);
            const compiled = TrackCompiler.compile(track);

            expect(compiled).toEqual(original);
            expect(TrackCompiler.compile(compiled)).toEqual(compiled);
            expect(compiled.assets).toBe(track.assets);
            expect(compiled.layerMix).toBe(track.layerMix);
            expect(track).toEqual(original);
        });
    });

    describe("compileSong", () => {
        it("compiles the saved arrangement and mix without modifying it or choosing samples", () => {
            const input = arrangedSong.build({
                definition: {
                    layers: [
                        SongLayerFactory.build({
                            events: [arrangedEvent.build()],
                        }),
                    ],
                },
            });
            const before = JSON.stringify(input);
            const playback = TrackCompiler.compileSong(input);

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
                            events: [
                                arrangedEvent.build({ id: "second-kick" }),
                            ],
                            gain: 0.25,
                            id: "other",
                            name: "Other drums",
                        }),
                    ],
                },
            });
            const playback = TrackCompiler.compileSong(input);

            expect(playback.triggers.map(({ velocity }) => velocity)).toEqual([
                0, 0.4, 0.2,
            ]);
            expect(playback.ambience[0].volume).toBe(0.2);
            expect(playback.sampleIds).toEqual([kick.sampleId, snare.sampleId]);

            const preview = TrackCompiler.compileSong(input, { liveMix: true });

            expect(preview.triggers.map(({ velocity }) => velocity)).toEqual([
                0.8, 0.8, 0.8,
            ]);
            expect(preview.layerMix?.[0]?.sampleGains).toEqual(
                drums.sampleGains
            );
        });
    });

    describe("secondsFor", () => {
        it("bakes 16th swing while leaving downbeats and eighths fixed", () => {
            expect(TrackCompiler.secondsFor("1:0:0", 60, 0.5)).toBe(4);
            expect(TrackCompiler.secondsFor("0:0:1", 60, 0.5)).toBeCloseTo(
                0.25 + 0.5 / 6
            );
            expect(TrackCompiler.secondsFor("0:0:2", 60, 0.5)).toBe(0.5);
        });

        it.each(["4n", "bad", {}, undefined])(
            "rejects unsupported generated timing: %s",
            (time) => {
                expect(() => TrackCompiler.secondsFor(time, 90)).toThrow(
                    "Unsupported generated time"
                );
            }
        );
    });
});
