import type {
    PreparedSample,
    SampleTrigger,
    TrackAmbience,
} from "@beets/common";
import { isString, sortBy, uniq } from "lodash-es";
import type { StationConfig } from "../types/index.ts";
import type { TheoryContext } from "./music-theory.ts";
import { Ambience } from "./layers/ambience.ts";
import { Bass } from "./layers/bass.ts";
import { Chops } from "./layers/chops.ts";
import { Drums } from "./layers/drums.ts";
import { Fx } from "./layers/fx.ts";
import { Loops } from "./layers/loops.ts";
import { SectionPlan } from "./section-plan.ts";

type ComposeOptions = {
    /** The track's tempo, already clamped to the station's tolerance */
    bpm: number;

    context: TheoryContext;

    /** The station's library, keyed by sample id */
    library: Record<string, PreparedSample>;

    /** Bar the music starts on, after the intro */
    startMeasure: number;

    station: StationConfig;

    /** Bars of music to fill */
    totalMeasures: number;
};

type Composition = {
    /** Beds looped under the whole track, outside the transport */
    ambience: TrackAmbience[];

    /** Sample ids that must be loaded before playback */
    sampleIds: string[];

    triggers: SampleTrigger[];
};

class SampleComposition {
    /** A layer the station omits contributes nothing. */
    static compose(options: ComposeOptions): Composition {
        const { station } = options;
        const { ambience, bass, chops, drums, fx, loops } = station.layers;
        const layerOptions = {
            ...options,
            sections: SectionPlan.build({
                mainLength: options.totalMeasures,
                sections: station.sections,
            }),
        };
        const triggers = [
            ...(drums == null
                ? []
                : Drums.compose({ ...layerOptions, layer: drums })),
            ...(bass == null
                ? []
                : Bass.compose({ ...layerOptions, layer: bass })),
            ...(chops == null
                ? []
                : Chops.compose({ ...layerOptions, layer: chops })),
            ...(fx == null ? [] : Fx.compose({ ...layerOptions, layer: fx })),
            ...(loops == null
                ? []
                : Loops.compose({ ...layerOptions, layer: loops })),
        ];
        const beds =
            ambience == null
                ? []
                : Ambience.compose({ ...layerOptions, layer: ambience });

        return {
            ambience: beds,
            sampleIds: uniq(
                [...triggers, ...beds].map(({ sampleId }) => sampleId)
            ),
            triggers: sortBy(triggers, (trigger) => barsBeats(trigger.time)),
        };
    }
}

/** Rough ordering key; exact scheduling is the transport's job. */
function barsBeats(time: SampleTrigger["time"]): number {
    if (!isString(time)) {
        return 0;
    }

    const [bars = 0, beats = 0, sixteenths = 0] = time.split(":").map(Number);

    return bars * 16 + beats * 4 + sixteenths;
}

export { SampleComposition };
