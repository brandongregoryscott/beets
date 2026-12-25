import { describe, expect, it } from "vitest";
import {
    SongFactory,
    SongLayerFactory,
    SongEventFactory,
} from "../src/testing/index.js";

describe("SongFactory", () => {
    it("composes Song, layer and event overrides with defaults", () => {
        const events = [
            SongEventFactory.build({ atBeat: 1 }),
            SongEventFactory.build({
                id: "event-2",
                sampleId: "sample000000002",
            }),
        ];
        const layers = [SongLayerFactory.build({ events, gain: 0.25 })];
        const song = SongFactory.build({ definition: { bpm: 120, layers } });

        expect(song.definition).toMatchObject({
            bpm: 120,
            key: "C",
            layers: [
                {
                    events: [
                        { atBeat: 1, id: "event-1", velocity: 0.8 },
                        {
                            id: "event-2",
                            sampleId: "sample000000002",
                            velocity: 0.8,
                        },
                    ],
                    gain: 0.25,
                    id: "drums",
                },
            ],
        });
        expect(
            SongFactory.build({ definition: { layers: [] } }).definition.layers
        ).toEqual([]);
    });

    it("isolates reused overrides, preset parameters and defaults between builds", () => {
        const events = [SongEventFactory.build({ velocity: 0.6 })];
        const layerFactory = SongLayerFactory.params({ events });
        const layers = [layerFactory.build()];
        const factory = SongFactory.params({ definition: { layers } });
        const edited = factory.build();

        edited.definition.layers[0].events[0].velocity = 0.1;
        edited.definition.layers.push(SongLayerFactory.build({ id: "other" }));

        expect(factory.build().definition.layers).toEqual(layers);
        expect(layers).toHaveLength(1);
        expect(layers[0].events[0].velocity).toBe(0.6);
        expect(layerFactory.build().events).toEqual(events);
        expect(events[0]).toMatchObject({ atBeat: 0, velocity: 0.6 });

        const defaultSong = SongFactory.build();

        defaultSong.definition.layers[0].events[0].velocity = 0;
        expect(
            SongFactory.build().definition.layers[0].events[0].velocity
        ).toBe(0.8);
    });
});
