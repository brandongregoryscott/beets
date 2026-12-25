import type {
    PreparedSample,
    ResolvedSamples,
    SampleTrigger,
    TrackAmbience,
} from "@beets/common";
import { sortBy, isString } from "lodash-es";
import type { StationConfig } from "../types/index.ts";
import type { LayerDescriptions } from "../types/production-preview.ts";
import type { LayerResult } from "./layers/layer-context.ts";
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
    preview: LayerDescriptions;

    /** Sample ids that must be loaded before playback */
    sampleIds: string[];

    /** What every layer resolved to, retained as production provenance. */
    samples: ResolvedSamples;

    triggers: SampleTrigger[];
};

class SampleComposition {
    /** Compose optional layers, retaining descriptions from the same choices. */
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
        const triggers: SampleTrigger[] = [];
        const sampleIds = new Set<string>();
        const preview: LayerDescriptions = { drums: [] };
        const samples: ResolvedSamples = {};

        function addSingleSampleLayer<
            TLayer extends "bass" | "chops" | "loops",
        >(
            layer: TLayer,
            result:
                LayerResult<NonNullable<LayerDescriptions[TLayer]>> | undefined
        ): void {
            if (result == null) {
                return;
            }

            preview[layer] = result.preview;
            samples[layer] = result.preview.sampleId;
            sampleIds.add(result.preview.sampleId);
            triggers.push(...result.triggers);
        }

        if (drums != null) {
            const result = Drums.compose({ ...layerOptions, layer: drums });

            preview.drums = result.preview;
            triggers.push(...result.triggers);
            samples.drums = Object.fromEntries(
                result.preview.map((row) => [row.role, row.sampleId])
            );

            Object.values(samples.drums).forEach((id) => sampleIds.add(id));
        }

        if (bass != null) {
            addSingleSampleLayer(
                "bass",
                Bass.compose({ ...layerOptions, layer: bass })
            );
        }

        if (chops != null) {
            addSingleSampleLayer(
                "chops",
                Chops.compose({ ...layerOptions, layer: chops })
            );
        }

        const effects =
            fx == null ? undefined : Fx.compose({ ...layerOptions, layer: fx });

        if (effects != null) {
            samples.fx = effects.preview.hits.map((hit) => hit.sampleId);

            samples.fx.forEach((id) => sampleIds.add(id));

            triggers.push(...effects.triggers);
        }

        if (loops != null) {
            addSingleSampleLayer(
                "loops",
                Loops.compose({ ...layerOptions, layer: loops })
            );
        }

        const beds =
            ambience == null
                ? []
                : Ambience.compose({ ...layerOptions, layer: ambience });

        beds.forEach((bed) => sampleIds.add(bed.sampleId));

        if (beds[0] != null) {
            samples.ambience = beds[0].sampleId;
        }

        return {
            ambience: beds,
            preview: { ...preview, fx: effects?.preview },
            sampleIds: [...sampleIds],
            samples,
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
export type { ComposeOptions, Composition };
