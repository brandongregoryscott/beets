import type { PreparedSample } from "@beets/common";
import { SampleDocument, SongDocument, TrackCompiler } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { sortBy } from "lodash-es";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { TrackSeedFactory } from "../test/factories/index.ts";
import { ProductionFixture } from "../test/production-fixture.ts";
import { recipeFixture } from "../test/recipe-fixture.ts";
import { readJsonFile } from "../utilities/read-json-file.ts";
import { Arrangement } from "./arrangement.ts";
import { MusicTheory } from "./music-theory.ts";
import { Producer } from "./producer.ts";
import { SamplePools } from "./sample-pools.ts";
import { SeedGenerator } from "./seed-generator.ts";
import { StationRecipe } from "./station-recipe.ts";

const STATION: StationConfig = {
    ...recipeFixture(),
    bpm: 90,
    repitchTolerance: 0.04,
};

const LIBRARY: Record<string, PreparedSample> = {
    "test/bass-c": sample({ group: "bass", id: "test/bass-c", pitch: "C" }),
    "test/break": sample({
        bars: 4,
        duration: 10.666667,
        group: "soul",
        id: "test/break",
        key: "E",
        keyConfidence: 0.8,
        mode: "major",
        slices: [0, 0.5, 1, 1.5],
        type: "chop-source",
    }),
    "test/fx-a": sample({ group: "vox", id: "test/fx-a" }),
    "test/fx-b": sample({ group: "vox", id: "test/fx-b" }),
    "test/kick-a": sample({ bank: "kit", id: "test/kick-a", role: "kick" }),
    "test/kick-b": sample({ bank: "kit", id: "test/kick-b", role: "kick" }),
    "test/loop-cmaj": sample({
        bars: 2,
        duration: 5.333333,
        group: "rhodes",
        id: "test/loop-cmaj",
        key: "C",
        mode: "major",
        type: "loop",
    }),
    "test/loop-fmaj": sample({
        bars: 2,
        duration: 5.333333,
        group: "guitar",
        id: "test/loop-fmaj",
        key: "F",
        mode: "major",
        type: "loop",
    }),
    "test/minor-break": sample({
        bars: 4,
        duration: 10.666667,
        group: "soul",
        id: "test/minor-break",
        key: "A",
        mode: "minor",
        slices: [0, 0.5],
        type: "chop-source",
    }),
    "test/minor-only": sample({
        bars: 4,
        duration: 10.666667,
        group: "minor",
        id: "test/minor-only",
        key: "A",
        keyConfidence: 0.9,
        mode: "minor",
        slices: [0, 0.5],
        type: "chop-source",
    }),
    "test/other-break": sample({
        bars: 4,
        duration: 10.666667,
        group: "funk",
        id: "test/other-break",
        key: null,
        slices: [0, 0.25],
        type: "chop-source",
    }),
    "test/room": sample({
        duration: 8,
        group: "beds",
        id: "test/room",
        type: "ambience",
    }),
    "test/snare-a": sample({ bank: "kit", id: "test/snare-a", role: "snare" }),
};

const DRUMS = { genre: "boombap" };

const SECTIONS = {
    arc: ["a", "b"],
    bars: 2,
    kinds: {
        a: { layers: ["drums"] },
        b: { layers: ["drums"] },
    },
};

describe("Producer", () => {
    describe("compose", () => {
        it("emits nothing for a station with no layers", () => {
            const result = compose(stationWith({}));

            expect(result.triggers).toEqual([]);
            expect(result.sampleIds).toEqual([]);
            expect(result.ambience).toEqual([]);
        });

        it("generates drums for every banked role", () => {
            const result = compose(stationWith({ drums: DRUMS }));
            const roles = result.sampleIds.map((id) => LIBRARY[id].role);

            // Which of the two kicks it draws depends on the seed.
            expect(sortBy(roles)).toEqual(["kick", "snare"]);
            expect(result.triggers.length).toBeGreaterThan(0);
        });

        it("repeats a role's pattern across every measure", () => {
            const result = compose(stationWith({ drums: DRUMS }));
            const bars = new Set(
                result.triggers.map(
                    (trigger) => String(trigger.time).split(":")[0]
                )
            );

            // startMeasure 1, four measures of music
            expect(sortBy([...bars])).toEqual(["1", "2", "3", "4"]);
        });

        it("emits nothing for a genre it does not know", () => {
            const result = compose(
                stationWith({ drums: { ...DRUMS, genre: "polka" } })
            );

            expect(result.triggers).toEqual([]);
        });

        it("plays only the roles a station asks for", () => {
            const result = compose(
                stationWith({ drums: { ...DRUMS, roles: ["snare"] } })
            );

            expect(result.sampleIds).toEqual(["test/snare-a"]);
        });

        /** A station without an intro starts on bar zero. */
        it("starts on the first bar when a station has no intro", () => {
            const result = Producer.compose({
                bpm: 90,
                context: MusicTheory.resolve(TrackSeedFactory.build()),
                library: LIBRARY,
                startMeasure: 0,
                station: stationWith({ drums: DRUMS }),
                totalMeasures: 4,
            });
            const bars = new Set(
                result.triggers.map(
                    (trigger) => String(trigger.time).split(":")[0]
                )
            );

            expect(bars).toContain("0");
        });

        it("plays a layer only in the sections that name it", () => {
            const result = compose(
                stationWith(
                    { drums: DRUMS },
                    {
                        arc: ["intro", "quiet", "outro"],
                        bars: 1,
                        kinds: {
                            intro: { layers: ["drums"] },
                            outro: { layers: ["drums"] },
                            quiet: { layers: [] },
                        },
                    }
                )
            );
            const bars = new Set(
                result.triggers.map(
                    (trigger) => String(trigger.time).split(":")[0]
                )
            );

            // Four bars of music from measure 1, and the arc stretches to
            // intro / quiet / quiet / outro — so only the ends have drums
            expect(sortBy([...bars])).toEqual(["1", "4"]);
        });

        it("varies the pattern from section to section", () => {
            const result = compose(
                stationWith(
                    { drums: { ...DRUMS, fill: 0 } },
                    {
                        arc: ["a", "b", "a", "b"],
                        bars: 1,
                        kinds: {
                            a: { layers: ["drums"] },
                            b: { layers: ["drums"] },
                        },
                    }
                )
            );
            const shapes = new Set(
                [...groupByBar(result.triggers).values()].map((steps) =>
                    steps.join(",")
                )
            );

            expect(shapes.size).toBeGreaterThan(1);
        });

        it("fills the last bar of a section when the station asks for one", () => {
            const filled = compose(
                stationWith({ drums: { ...DRUMS, fill: 1 } }, SECTIONS)
            );
            const plain = compose(
                stationWith({ drums: { ...DRUMS, fill: 0 } }, SECTIONS)
            );

            // A fill is a busier bar, so the track gains hits rather than
            // merely rearranging them
            expect(filled.triggers.length).toBeGreaterThan(
                plain.triggers.length
            );
        });

        it("accents and humanises hits rather than firing them flat", () => {
            const result = compose(
                stationWith({ drums: { ...DRUMS, humanize: 0.1 } })
            );
            const velocities = new Set(
                result.triggers.map((trigger) => trigger.velocity)
            );

            expect(velocities.size).toBeGreaterThan(4);
        });

        it("keeps every velocity playable", () => {
            const result = compose(
                stationWith({ drums: { ...DRUMS, humanize: 1 } })
            );

            result.triggers.forEach((trigger) => {
                expect(trigger.velocity).toBeGreaterThan(0);
                expect(trigger.velocity).toBeLessThanOrEqual(1);
            });
        });

        it("transposes the bass to follow the chord progression", () => {
            const result = compose(
                stationWith({
                    bass: {
                        group: "bass",
                        patterns: ["x---------------"],
                    },
                })
            );
            const transposes = result.triggers.map(
                (trigger) => trigger.transpose
            );

            // Four different chords, so not every bar sits at the same pitch
            expect(new Set(transposes).size).toBeGreaterThan(1);
        });

        it.each([
            { fallback: "D", pitch: "C", source: "the sample's own pitch" },
            { fallback: "C", pitch: null, source: "the recipe's fallback" },
        ])("measures bass transposes from $source", (options) => {
            const { fallback, pitch } = options;
            const id = "test/bass";
            const result = compose(
                stationWith({
                    bass: { patterns: ["x---"], rootPitch: fallback },
                }),
                { [id]: sample({ group: "bass", id, pitch }) }
            );

            // Chord roots C, G, A, F in C major, measured from C.
            expect(result.triggers.map(({ transpose }) => transpose)).toEqual([
                0, 7, 9, 5,
            ]);
        });

        it("scatters fx one-shots across the track", () => {
            const result = compose(
                stationWith({ fx: { onSection: 1, perBar: 1, volume: 0.8 } })
            );

            expect(result.triggers.length).toBeGreaterThan(0);

            result.sampleIds.forEach((id) => {
                expect(LIBRARY[id].type).toBe("one-shot");
            });
        });

        it("places nothing when the station asks for nothing", () => {
            const result = compose(
                stationWith({ fx: { onSection: 0, perBar: 0 } })
            );

            expect(result.triggers).toEqual([]);
        });

        it("draws on more than one sample when the pool has several", () => {
            const result = compose(
                stationWith({ fx: { onSection: 1, perBar: 1 } })
            );

            expect(result.sampleIds.length).toBeGreaterThan(1);
        });

        /** The bass one-shot already has a part to play. */
        it("keeps whatever the bass draws from out of the fx pool", () => {
            const station = stationWith({
                bass: { patterns: ["x---------------"] },
                fx: {},
            });

            const pool = SamplePools.fx(LIBRARY, station);

            expect(pool.map((sample) => sample.id)).not.toContain(
                "test/bass-c"
            );
            expect(pool.map((sample) => sample.id)).toContain("test/fx-a");
        });

        it("never draws a drum, since those have a role to play", () => {
            const result = compose(
                stationWith({ fx: { onSection: 1, perBar: 1 } })
            );

            result.sampleIds.forEach((id) => {
                expect(LIBRARY[id].role).toBeUndefined();
            });
        });

        it("varies the level, so a garnish sounds like one", () => {
            const result = compose(
                stationWith({ fx: { onSection: 1, perBar: 1, volume: 1 } })
            );
            const velocities = new Set(
                result.triggers.map((trigger) => trigger.velocity)
            );

            expect(velocities.size).toBeGreaterThan(1);
        });

        it("only plays in the sections that name it", () => {
            const result = compose(
                stationWith(
                    { fx: { onSection: 1, perBar: 0 } },
                    {
                        arc: ["quiet", "loud"],
                        bars: 2,
                        kinds: {
                            loud: { layers: ["fx"] },
                            quiet: { layers: [] },
                        },
                    }
                )
            );
            const bars = result.triggers.map(
                (trigger) => String(trigger.time).split(":")[0]
            );

            // Music starts at measure 1; the first two bars are the quiet one
            expect(bars).toEqual(["3"]);
        });

        it("loops one ambience bed under the whole track", () => {
            const result = compose(
                stationWith({ ambience: { group: "beds", volume: 0.3 } })
            );

            expect(result.ambience).toEqual([
                { sampleId: "test/room", volume: 0.3 },
            ]);
            expect(result.sampleIds).toEqual(["test/room"]);
            // It has no tempo relationship, so it is looped rather than fired
            expect(result.triggers).toEqual([]);
        });

        it("takes the exact ambience ids when a station names them", () => {
            const result = compose(
                stationWith({
                    ambience: { sampleIds: ["test/room"], volume: 0.5 },
                })
            );

            expect(result.ambience).toEqual([
                { sampleId: "test/room", volume: 0.5 },
            ]);
        });

        it("has no ambience when the group holds nothing", () => {
            const result = compose(
                stationWith({ ambience: { group: "nope", volume: 0.3 } })
            );

            expect(result.ambience).toEqual([]);
        });

        it("selects a chop source by its folder group", () => {
            const result = compose(
                stationWith({
                    chops: { genre: "boombap", group: "soul" },
                })
            );

            expect(result.sampleIds).toEqual(["test/break"]);
        });

        it("plays each chop only until the next slice", () => {
            const result = compose(
                stationWith({
                    chops: { genre: "boombap", group: "soul" },
                })
            );

            // slices are 0, 0.5, 1, 1.5 on a 10.666667s source
            const durations = new Set(
                result.triggers.map((trigger) => trigger.duration)
            );

            expect([...durations].every((value) => value != null)).toBe(true);
            expect(Math.max(...[...durations].map(Number))).toBeLessThanOrEqual(
                9.2
            );
        });

        it("moves a pitched chop into the track's key", () => {
            const result = compose(
                stationWith({ chops: { genre: "boombap", group: "soul" } })
            );
            const transposes = new Set(
                result.triggers.map((trigger) => trigger.transpose)
            );

            // The track is in C major and the source is in E, so every hit
            // moves down four semitones — the shorter way round
            expect(transposes.size).toBe(1);
            expect([...transposes][0]).toBe(-4);
        });

        /** A minor and C major are the same seven notes. */
        it("uses a source from a related mode, moved into the scale", () => {
            const result = compose(
                stationWith({ chops: { genre: "boombap", group: "minor" } })
            );
            const transposes = new Set(
                result.triggers.map((trigger) => trigger.transpose)
            );

            // A minor's parent is C, and the track is in C major already
            expect(result.sampleIds).toEqual(["test/minor-only"]);
            expect([...transposes]).toEqual([0]);
        });

        it("leaves an unpitched chop source alone", () => {
            const result = compose(
                stationWith({ chops: { genre: "boombap", group: "funk" } })
            );

            result.triggers.forEach((trigger) => {
                expect(trigger.transpose).toBeUndefined();
            });
        });

        it("emits nothing for a chop genre it does not know", () => {
            const result = compose(
                stationWith({ chops: { genre: "polka", group: "soul" } })
            );

            expect(result.triggers).toEqual([]);
        });

        it("emits nothing when no chop source matches the group", () => {
            const result = compose(
                stationWith({ chops: { genre: "boombap", group: "nope" } })
            );

            expect(result.triggers).toEqual([]);
        });

        it("keeps every chop inside the source's slice list", () => {
            const result = compose(
                stationWith({ chops: { genre: "boombap", group: "soul" } })
            );
            const offsets = new Set(
                result.triggers.map((trigger) => trigger.offset)
            );

            expect([...offsets].every((offset) => offset < 10.666667)).toBe(
                true
            );
        });

        it("picks a loop already in the track's key", () => {
            // The test seed resolves to C major
            const result = compose(stationWith({ loops: {} }));

            expect(result.sampleIds).toEqual(["test/loop-cmaj"]);
        });

        it("repeats a loop across the track, one trigger per its own length", () => {
            const result = compose(stationWith({ loops: {} }));

            // A 2-bar loop over 4 measures of music, starting at bar 1
            expect(
                result.triggers.map((trigger) => String(trigger.time))
            ).toEqual(["1:0:0", "3:0:0"]);
        });

        it("gives a track no loop rather than a badly-pitched one", () => {
            const result = compose(
                stationWith({ loops: { group: "nothing-here" } })
            );

            expect(result.triggers).toEqual([]);
            expect(result.sampleIds).toEqual([]);
        });

        it("restricts a loop to its folder group when asked", () => {
            const result = compose(stationWith({ loops: { group: "guitar" } }));

            // loop-fmaj is the only guitar loop, and it is in the wrong key
            expect(result.sampleIds).toEqual([]);
        });

        it("rates a loop to the track tempo so it still fills its bars", () => {
            const result = Producer.compose({
                // 4% under the station's 90
                bpm: 86.4,
                context: MusicTheory.resolve(
                    TrackSeedFactory.build({ chords: [1, 5, 6, 4] })
                ),
                library: LIBRARY,
                startMeasure: 1,
                station: stationWith({ loops: {} }),
                totalMeasures: 4,
            });

            expect(result.triggers[0].rate).toBeCloseTo(86.4 / 90, 6);
        });

        it("counts ambience among the samples to load", () => {
            const result = compose(
                stationWith({
                    ambience: { sampleIds: ["test/kick-a"], volume: 0.3 },
                })
            );

            expect(result.sampleIds).toEqual(["test/kick-a"]);
            expect(result.triggers).toEqual([]);
        });

        it("orders triggers by time", () => {
            const result = compose(stationWith({ drums: DRUMS }));
            const times = result.triggers.map((trigger) =>
                String(trigger.time)
            );

            expect(times).toEqual(sortBy(times, barBeatValue));
        });

        it("makes the same choices whatever order the library is in", () => {
            const station = stationWith({
                ambience: { volume: 0.2 },
                bass: { patterns: ["x---", "x-x-"] },
                chops: { genre: "boombap" },
                drums: DRUMS,
                fx: { onSection: 1, perBar: 1 },
                loops: {},
            });
            const reversed = Object.fromEntries(
                Object.entries(LIBRARY).reverse()
            );

            expect(compose(station, reversed)).toEqual(compose(station));
        });
    });

    describe("generateSong", () => {
        it("generates editable DB sample references with the same timing, slices and rates as the producer", () => {
            const options = ProductionFixture.build();
            const samples = uploadedSamples(Object.values(options.library));
            const seed = TrackSeedFactory.build({ bpm: 93 });
            const generated = Producer.generateSong({
                samples,
                seed,
                station: options.station,
            });
            const again = Producer.generateSong({
                samples,
                seed,
                station: options.station,
            });
            const original = TrackCompiler.compile(
                Producer.produce({
                    library: Producer.generationLibrary(samples),
                    seed,
                    station: options.station,
                }).track
            );
            const playback = TrackCompiler.compileSong(generated);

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
                    library: Producer.generationLibrary(samples),
                    station,
                });

                for (const seed of seeds) {
                    const { definition } = Producer.generateSong({
                        samples,
                        seed,
                        station,
                    });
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

                    const again = Producer.generateSong({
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
                const { definition } = Producer.generateSong({
                    samples: library,
                    seed,
                    station,
                });

                expect(definition.layers.map(({ id }) => id)).toEqual([
                    "drums",
                ]);
            }
        });
    });

    describe("produce", () => {
        /** A separately seeded plan can disagree with the generated length. */
        it("builds a track to the length its arrangement plans", () => {
            const seed = TrackSeedFactory.build();
            const station: StationConfig = {
                ...STATION,
                arrangement: {
                    intro: 1,
                    measures: { max: 48, min: 32 },
                    outro: 3,
                },
            };
            const library = {};

            const arrangement = Arrangement.forContext(
                MusicTheory.resolve(seed),
                station
            );
            const { track } = Producer.produce({ library, seed, station });

            expect(track.numMeasures).toBe(
                station.arrangement.intro +
                    arrangement.mainLength +
                    station.arrangement.outro
            );
        });

        describe("tempo", () => {
            it("keeps a tempo already inside the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 88 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(88);
            });

            it("clamps a tempo below the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 70 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(86.4);
            });

            it("clamps a tempo above the tolerance", () => {
                const seed = TrackSeedFactory.build({ bpm: 140 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                expect(result).toBe(93.6);
            });

            it("rounds away floating-point noise from the bounds", () => {
                const seed = TrackSeedFactory.build({ bpm: 1 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: STATION,
                }).track.bpm;

                // 90 * 0.96 is 86.39999999999999 in binary floating point
                expect(Number.isInteger(result * 100)).toBe(true);
            });

            it("uses the canonical tempo when the tolerance is zero", () => {
                const seed = TrackSeedFactory.build({ bpm: 120 });

                const result = Producer.produce({
                    library: {},
                    seed,
                    station: { ...STATION, repitchTolerance: 0 },
                }).track.bpm;

                expect(result).toBe(90);
            });
        });
    });
});

function loadRecipe(stationId: string) {
    return readJsonFile(
        resolve(import.meta.dirname, `../../config/stations/${stationId}.json`),
        StationRecipe.parse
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

function barBeatValue(time: string): number {
    const [bars = 0, beats = 0, sixteenths = 0] = time.split(":").map(Number);

    return bars * 16 + beats * 4 + sixteenths;
}

function compose(station: StationConfig, library = LIBRARY) {
    return Producer.compose({
        bpm: 90,
        context: MusicTheory.resolve(
            TrackSeedFactory.build({ chords: [1, 5, 6, 4] })
        ),
        library,
        startMeasure: 1,
        station,
        totalMeasures: 4,
    });
}

function sample(overrides: Partial<PreparedSample>): PreparedSample {
    return PreparedSampleFactory.build(overrides);
}

/** Steps hit in each bar, so a test can compare one bar against another. */
function groupByBar(triggers: { time: unknown }[]): Map<string, number[]> {
    const bars = new Map<string, number[]>();

    triggers.forEach((trigger) => {
        const [bar, beat, sixteenth] = String(trigger.time).split(":");
        const step = Number(beat) * 4 + Number(sixteenth);

        bars.set(bar, [...(bars.get(bar) ?? []), step]);
    });

    return bars;
}

function stationWith(
    layers: StationConfig["layers"],
    sections?: StationConfig["sections"]
): StationConfig {
    return {
        arrangement: { intro: 1, measures: { max: 8, min: 4 }, outro: 2 },
        bpm: 90,
        fadeOutDuration: 8,
        id: "test",
        layers,
        name: "Test",
        repitchTolerance: 0.04,
        sections,
    };
}
