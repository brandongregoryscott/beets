import type { PreparedSample } from "@beets/common";
import {
    SampleDocument,
    SongDocument,
    SongPlayback,
    compileTrack,
} from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { ProductionFixture } from "../test/production-fixture.ts";
import { readJsonFile } from "../utilities/read-json-file.ts";
import { validStation } from "../utilities/validation/station.ts";
import { generateSong, generationLibrary } from "./generate-song.ts";
import { Producer } from "./producer.ts";
import { SeedGenerator } from "./seed-generator.ts";

describe("generateSong and generationLibrary", () => {
    it("generates editable DB sample references with the same timing, slices and rates as the producer", () => {
        const { options } = ProductionFixture.build(false);
        const samples = uploadedSamples(Object.values(options.library));
        const seed = TrackSeedFactory.build({ bpm: 93 });
        const generated = generateSong({
            samples,
            seed,
            station: options.station,
        });
        const again = generateSong({ samples, seed, station: options.station });
        const original = compileTrack(
            Producer.produce({
                library: generationLibrary(samples),
                seed,
                station: options.station,
            }).track
        );
        const playback = SongPlayback.compile(generated);

        expect(
            SongDocument.parse(JSON.parse(JSON.stringify(generated)))
        ).toEqual(generated);
        expect(again.definition).toEqual(generated.definition);
        expect(again.id).not.toBe(generated.id);
        expect(playback.triggers).toHaveLength(original.triggers.length);

        playback.triggers.forEach((event, index) => {
            const source = original.triggers[index];

            expect(event.time).toBeCloseTo(source.time, 10);
            expect(event.offset).toBe(source.offset);
            expect(event.duration).toBe(source.duration);
            expect(event.rate).toBe(source.rate);
            expect(event.velocity).toBe(source.velocity);
            expect(
                samples.find((sample) => sample.id === event.sampleId)?.name
            ).toBe(source.sampleId);
        });

        expect(JSON.stringify(generated)).not.toContain("frozen/");
        expect(JSON.stringify(generated)).not.toContain("audio.mp3");
    });

    it.each(["boombap", "lofi"])(
        "writes deterministic chop events from uploaded sources for %s",
        async (stationId) => {
            const station = await loadRecipe(stationId);
            const slices = [0, 0.5, 1, 1.5];
            const samples = uploadedSamples([
                PreparedSampleFactory.build({
                    id: `${stationId}/drums/kick`,
                    role: "kick",
                }),
                PreparedSampleFactory.build({
                    duration: 2,
                    group: "soul",
                    id: `${stationId}/chops/soul/a`,
                    slices,
                    type: "chop-source",
                }),
                PreparedSampleFactory.build({
                    duration: 2,
                    id: `${stationId}/chops/b`,
                    slices,
                    type: "chop-source",
                }),
            ]);
            const [, firstChop, secondChop] = samples;
            const seeds = SeedGenerator.propose({
                count: 8,
                library: generationLibrary(samples),
                station,
            });

            for (const seed of seeds) {
                const { definition } = generateSong({ samples, seed, station });
                const events =
                    definition.layers.find(({ id }) => id === "chops")
                        ?.events ?? [];
                const chopSections = definition.sections.filter(
                    ({ name }) => name === "full" || name === "break"
                );

                expect(events.length, seed.id).toBeGreaterThan(0);

                for (const event of events) {
                    expect([firstChop.id, secondChop.id]).toContain(
                        event.sampleId
                    );
                    expect(slices).toContain(event.offsetSeconds);
                    expect(
                        chopSections.some(
                            ({ lengthBeats, startBeat }) =>
                                event.atBeat >= startBeat - 1e-9 &&
                                event.atBeat < startBeat + lengthBeats
                        )
                    ).toBe(true);
                }

                const again = generateSong({
                    samples: [...samples].reverse(),
                    seed,
                    station,
                });

                expect(again.definition).toEqual(definition);
            }
        }
    );

    it("omits the chop layer when no uploaded source qualifies", async () => {
        const station = await loadRecipe("boombap");
        const samples = uploadedSamples([
            PreparedSampleFactory.build({
                id: "boombap/drums/kick",
                role: "kick",
            }),
            PreparedSampleFactory.build({
                id: "boombap/chops/unsliced",
                type: "chop-source",
            }),
            PreparedSampleFactory.build({
                id: "boombap/chops/empty",
                slices: [],
                type: "chop-source",
            }),
            PreparedSampleFactory.build({
                id: "lofi/chops/sliced",
                slices: [0],
                type: "chop-source",
            }),
            PreparedSampleFactory.build({
                id: "boombap/chops/one-shot",
                slices: [0],
            }),
        ]);
        const seed = TrackSeedFactory.build();

        for (const library of [samples.slice(0, 1), samples]) {
            const { definition } = generateSong({
                samples: library,
                seed,
                station,
            });

            expect(definition.layers.map(({ id }) => id)).toEqual(["drums"]);
        }
    });
});

function loadRecipe(stationId: string) {
    return readJsonFile(
        resolve(import.meta.dirname, `../../config/stations/${stationId}.json`),
        validStation
    );
}

function uploadedSamples(samples: PreparedSample[]) {
    return samples.map((sample, index) =>
        SampleDocument.parse({
            audioUrl: `http://localhost:8090/api/files/samples/${index}/audio.mp3`,
            id: `sample${String(index).padStart(9, "0")}`,
            metadata: SampleDocument.parseMetadata(sample),
            name: sample.id,
        })
    );
}
