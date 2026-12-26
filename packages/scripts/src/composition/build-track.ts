import type { Track } from "@beets/common";
import { SongDocument } from "@beets/common";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import type { Arrangement } from "./arrangement.ts";
import type { TheoryContext } from "./music-theory.ts";
import type { Composition } from "./sample-composition.ts";
import { CoreUtils } from "../utilities/core-utils.ts";

type BuildOptions = {
    arrangement: Arrangement;

    /** Already clamped to the station's repitch tolerance */
    bpm: number;

    composition: Composition;
    seed: TrackSeed;
    station: StationConfig;
    theoryContext: TheoryContext;
};

function buildTrack(options: BuildOptions): Track {
    const { arrangement, bpm, composition, seed, station, theoryContext } =
        options;
    const id = seed.id ?? "";
    const hash = CoreUtils.hashString(id);

    return {
        ambience: composition.ambience,
        bpm,
        fadeOutDuration: station.fadeOutDuration,
        id,
        key: theoryContext.tonic,
        mode: theoryContext.mode,
        numMeasures: arrangement.numMeasures,
        sampleIds: composition.sampleIds,
        samples: composition.samples,
        stationId: station.id,
        swing: station.layers.drums?.swing ?? 0,
        title: SongDocument.generateTitle(() => CoreUtils.random(hash)),
        triggers: composition.triggers,
    };
}

export { buildTrack };
