import {
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { SongSteps } from "./song-steps";

describe("SongSteps", () => {
    it("builds each visible pattern with the same rounding as step selection", () => {
        const event = SongEventFactory.build({ atBeat: 0.02 });
        const snare = SongEventFactory.build({
            atBeat: 4.25,
            id: "snare",
            sampleId: "sample000000002",
        });
        const layer = SongLayerFactory.build({
            events: [
                event,
                SongEventFactory.build({
                    atBeat: 3.9,
                    id: "early-downbeat",
                }),
                SongEventFactory.build({ atBeat: 4.1, id: "late-downbeat" }),
                snare,
            ],
        });

        expect(SongSteps.patterns(layer.events, 0)).toEqual(
            new Map([[event.sampleId, "x---------------"]])
        );
        expect(SongSteps.patterns(layer.events, 1)).toEqual(
            new Map([
                [event.sampleId, "x---------------"],
                [snare.sampleId, "-x--------------"],
            ])
        );
    });

    it("removes a humanized hit through its visible cell without changing other events", () => {
        const later = SongEventFactory.build({ atBeat: 4.03, id: "later" });
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build({ atBeat: 0.02 }),
                            later,
                        ],
                    }),
                ],
            },
        });

        const selection = {
            bar: 0,
            layerId: "drums",
            sampleId: "sample000000001",
            step: 0,
        };
        const edited = SongSteps.toggle(song, selection, "new-hit");

        expect(edited.definition.layers[0].events).toEqual([later]);
        expect(song.definition.layers[0].events).toHaveLength(2);
    });

    it("adds a step using the sample's recorded source slice and playback rate", () => {
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build({
                                atBeat: 0.02,
                                durationSeconds: 0.15,
                                offsetSeconds: 0.2,
                                playbackRate: 0.8,
                            }),
                        ],
                    }),
                ],
            },
        });

        const edited = SongSteps.toggle(
            song,
            { bar: 1, layerId: "drums", sampleId: "sample000000001", step: 2 },
            "new-hit"
        );

        expect(edited.definition.layers[0].events[1]).toMatchObject({
            atBeat: 4.5,
            durationSeconds: 0.15,
            id: "new-hit",
            offsetSeconds: 0.2,
            playbackRate: 0.8,
        });
        expect(edited.definition.layers[0].events[0].atBeat).toBe(0.02);
    });

    it("does not create an event beyond the song or outside the grid", () => {
        const song = SongFactory.build();

        for (const [bar, step] of [
            [2, 0],
            [0, 16],
            [0, -1],
            [NaN, 0],
        ]) {
            expect(
                SongSteps.toggle(
                    song,
                    {
                        bar,
                        layerId: "drums",
                        sampleId: "sample000000001",
                        step,
                    },
                    "new-hit"
                )
            ).toBe(song);
        }
    });
});
