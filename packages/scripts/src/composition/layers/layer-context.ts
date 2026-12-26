import type { PreparedSample, SampleTrigger } from "@beets/common";
import type { StationConfig } from "../../types/index.ts";
import type { TheoryContext } from "../music-theory.ts";
import type { Section } from "../section-plan.ts";

type LayerOptions<TLayer> = {
    bpm: number;
    context: TheoryContext;
    layer: TLayer;
    library: Record<string, PreparedSample>;
    sections: Section[];
    startMeasure: number;
    station: StationConfig;
};

type LayerResult<TDescription> = {
    preview: TDescription;
    triggers: SampleTrigger[];
};

/** One bar of sixteenths; the unit generated patterns cover. */
const STEPS_PER_BAR = 16;

/** PatternEngine uses 128 ticks per quarter. */
const TICKS_PER_STEP = 32;

/** Runs a callback for every bar a layer plays, in order. */
function eachBar(
    sections: Section[],
    layerName: string,
    each: (measure: number, sectionIndex: number) => void
): void {
    sections.forEach((section, sectionIndex) => {
        if (!section.layers.includes(layerName)) {
            return;
        }

        for (let bar = 0; bar < section.bars; bar += 1) {
            each(section.startMeasure + bar, sectionIndex);
        }
    });
}

// eslint-disable-next-line collation/export-matches-filename
export { eachBar, STEPS_PER_BAR, TICKS_PER_STEP };
export type { LayerOptions, LayerResult };
