import type { PreparedSample, Track } from "@beets/common";
import { DrumRoles } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import { isEmpty } from "lodash-es";
import { describe, expect, it } from "vitest";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import { validSampleLibrary } from "../utilities/validation/sample.ts";
import { Producer } from "./producer.ts";
import { SamplePools } from "./sample-pools.ts";
import { SeedGenerator } from "./seed-generator.ts";

type StationRecipeModule = { default: StationConfig };

describe("produce with synthetic prepared metadata", () => {
    const STATION_IDS = ["lofi", "boombap"];

    /** How many of a station's own candidates to check. */
    const SEED_COUNT = 8;

    /** Exercise recipe selection without shipping or preserving prepared content. */
    describe("station composition", () => {
        STATION_IDS.forEach((stationId) => {
            describe(stationId, () => {
                it("fills every layer it declares", async () => {
                    const { library, seeds, station } = await load(stationId);
                    const tracks = seeds.map(
                        (seed) =>
                            Producer.produce({ library, seed, station }).track
                    );

                    Object.keys(station.layers).forEach((layer) => {
                        const filled = tracks.some((track) =>
                            isFilled({ layer, library, station, track })
                        );

                        expect(filled, layer).toBe(true);
                    });
                });

                it("plays only samples the library holds", async () => {
                    const { library, seeds, station } = await load(stationId);
                    const triggers = seeds.flatMap((seed) =>
                        triggersFor(library, station, seed)
                    );

                    expect(triggers.length).toBeGreaterThan(0);

                    triggers.forEach((trigger) => {
                        expect(
                            library[trigger.sampleId],
                            trigger.sampleId
                        ).toBeDefined();
                    });
                });

                it("plays only its own station's samples", async () => {
                    const { library, seeds, station } = await load(stationId);
                    const foreign = seeds
                        .flatMap((seed) => triggersFor(library, station, seed))
                        .filter(
                            (trigger) =>
                                !trigger.sampleId.startsWith(`${stationId}/`)
                        );

                    expect(foreign).toEqual([]);
                });

                it("produces the same track twice for one seed", async () => {
                    const { library, seeds, station } = await load(stationId);
                    const [seed] = seeds;

                    expect(triggersFor(library, station, seed)).toEqual(
                        triggersFor(library, station, seed)
                    );
                });
            });
        });
    });

    /** A station's own candidates, so keys are ones its loops can serve. */
    async function load(stationId: string): Promise<{
        library: Record<string, PreparedSample>;
        seeds: TrackSeed[];
        station: StationConfig;
    }> {
        const recipes = await Promise.all(
            STATION_IDS.map((id) =>
                import(`../../config/stations/${id}.json`).then(
                    (module: StationRecipeModule) => module.default
                )
            )
        );
        const station = recipes.find((recipe) => recipe.id === stationId);

        if (station == null) {
            throw new Error("Missing recipe");
        }

        const library = Object.fromEntries(
            recipes.flatMap((recipe) => {
                const beat = 60 / recipe.bpm;
                const samples = [
                    PreparedSampleFactory.build({
                        group: recipe.layers.bass?.group ?? "bass",
                        id: `${recipe.id}/bass/test`,
                        pitch: "C",
                    }),
                    PreparedSampleFactory.build({
                        group: "fx",
                        id: `${recipe.id}/fx/test`,
                    }),
                    PreparedSampleFactory.build({
                        duration: 4,
                        fit: "ambience",
                        fitStrategy: "loop",
                        id: `${recipe.id}/ambience/test`,
                        type: "ambience",
                    }),
                    PreparedSampleFactory.build({
                        bars: 2,
                        duration: 8 * beat,
                        group: recipe.layers.loops?.group ?? "loops",
                        id: `${recipe.id}/loops/test`,
                        key: "C",
                        mode: "major",
                        type: "loop",
                    }),
                    PreparedSampleFactory.build({
                        bars: 1,
                        duration: 4 * beat,
                        group: recipe.layers.chops?.group ?? "chops",
                        id: `${recipe.id}/chops/test`,
                        key: "C",
                        mode: "major",
                        slices: Array.from(
                            { length: 16 },
                            (_unused, index) => (index * beat) / 4
                        ),
                        type: "chop-source",
                    }),
                    ...Object.values(DrumRoles).map((role) =>
                        PreparedSampleFactory.build({
                            id: `${recipe.id}/drums/${role}`,
                            role,
                        })
                    ),
                ];

                return samples.map((sample) => [sample.id, sample]);
            })
        );

        if (!validSampleLibrary(library)) {
            throw new Error("Invalid sample library");
        }

        return {
            library,
            seeds: SeedGenerator.propose({
                count: SEED_COUNT,
                library,
                station,
            }),
            station,
        };
    }

    function triggersFor(
        library: Record<string, PreparedSample>,
        station: StationConfig,
        seed: TrackSeed
    ) {
        return Producer.produce({ library, seed, station }).track.triggers;
    }

    type FilledOptions = {
        layer: string;
        library: Record<string, PreparedSample>;
        station: StationConfig;
        track: Track;
    };

    /**
     * Whether a layer put something in a track. Checked per layer because bass,
     * drums and fx are all one-shots.
     */
    function isFilled(options: FilledOptions): boolean {
        const { layer, library, station, track } = options;
        const played = track.sampleIds.flatMap((id) =>
            library[id] == null ? [] : [library[id]]
        );

        if (layer === "ambience") {
            return !isEmpty(track.ambience);
        }

        if (layer === "bass") {
            return SamplePools.bass(library, station).some((sample) =>
                track.sampleIds.includes(sample.id)
            );
        }

        if (layer === "chops") {
            return played.some((sample) => sample.type === "chop-source");
        }

        if (layer === "drums") {
            return played.some((sample) => sample.role != null);
        }

        if (layer === "fx") {
            return SamplePools.fx(library, station).some((sample) =>
                track.sampleIds.includes(sample.id)
            );
        }

        if (layer === "loops") {
            return played.some((sample) => sample.type === "loop");
        }

        return true;
    }
});
