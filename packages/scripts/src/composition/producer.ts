import type { PreparedSample } from "@beets/common";
import { clamp } from "lodash-es";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import { ArrangementUtils } from "./arrangement.ts";
import { buildTrack } from "./build-track.ts";
import { MusicTheory } from "./music-theory.ts";
import { SampleComposition } from "./sample-composition.ts";

type ProduceOptions = {
    /** The station's library, keyed by sample id */
    library: Record<string, PreparedSample>;

    seed: TrackSeed;

    station: StationConfig;
};

class Producer {
    /** Deterministically produces a Track from a TrackSeed and a station. */
    static produce(options: ProduceOptions) {
        const { library, seed, station } = options;

        const theoryContext = MusicTheory.resolve(seed);
        const arrangement = ArrangementUtils.forContext(theoryContext, station);

        const bpm = resolveBpm(seed.bpm, station);
        const composition = SampleComposition.compose({
            bpm,
            context: theoryContext,
            library,
            startMeasure: arrangement.introLength,
            station,
            totalMeasures: arrangement.mainLength,
        });

        const track = buildTrack({
            arrangement,
            bpm,
            composition,
            seed,
            station,
            theoryContext,
        });

        return {
            arrangement,
            context: theoryContext,
            preview: composition.preview,
            track,
        };
    }
}

/** Clamp requested tempo to the station's repitch tolerance. */
function resolveBpm(requested: number, parameter: StationConfig): number {
    const { bpm, repitchTolerance } = parameter;

    return (
        Math.round(
            clamp(
                requested,
                bpm * (1 - repitchTolerance),
                bpm * (1 + repitchTolerance)
            ) * 100
        ) / 100
    );
}

export { Producer };
