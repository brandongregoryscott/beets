import { describe, expect, it } from "vitest";
import type { Track } from "./track.js";
import { SongPlayback } from "../song-playback.js";
import { SongFactory } from "../testing/index.js";
import { compileTrack, secondsFor } from "./compile-track.js";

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

describe("compileTrack and secondsFor", () => {
    describe("compileTrack", () => {
        it("requires an event's layer before it can become a playback trigger", () => {
            const track = trackFactory.build({
                triggers: [
                    { offset: 0, sampleId: "kick", time: 0, velocity: 1 },
                ],
            });

            const result = () => compileTrack(track);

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

            const compiled = compileTrack(track);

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
                ...SongPlayback.compile(SongFactory.build(), { liveMix: true }),
                assets: {},
            };
            const original = structuredClone(track);
            const compiled = compileTrack(track);

            expect(compiled).toEqual(original);
            expect(compileTrack(compiled)).toEqual(compiled);
            expect(compiled.assets).toBe(track.assets);
            expect(compiled.layerMix).toBe(track.layerMix);
            expect(track).toEqual(original);
        });
    });

    describe("secondsFor", () => {
        it("bakes 16th swing while leaving downbeats and eighths fixed", () => {
            expect(secondsFor("1:0:0", 60, 0.5)).toBe(4);
            expect(secondsFor("0:0:1", 60, 0.5)).toBeCloseTo(0.25 + 0.5 / 6);
            expect(secondsFor("0:0:2", 60, 0.5)).toBe(0.5);
        });

        it.each(["4n", "bad", {}, undefined])(
            "rejects unsupported generated timing: %s",
            (time) => {
                expect(() => secondsFor(time, 90)).toThrow(
                    "Unsupported generated time"
                );
            }
        );
    });
});
