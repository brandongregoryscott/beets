import type { PreparedSample, Track } from "@beets/common";
import { SongDocument } from "@beets/common";
import { clamp } from "lodash-es";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import { CoreUtils } from "../utilities/core-utils.ts";
import { ArrangementUtils } from "./arrangement-utils.ts";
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

        const hash = CoreUtils.hashString(seed.id);
        const track: Track = {
            ...composition,
            bpm,
            fadeOutDuration: station.fadeOutDuration,
            id: seed.id,
            key: theoryContext.tonic,
            mode: theoryContext.mode,
            numMeasures: arrangement.numMeasures,
            swing: station.layers.drums?.swing ?? 0,
            title: SongDocument.generateTitle(() => CoreUtils.random(hash)),
        };

        return { arrangement, track };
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
