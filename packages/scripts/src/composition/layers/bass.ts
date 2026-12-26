import type { SampleTrigger } from "@beets/common";
import * as Tonal from "@tonaljs/tonal";
import { isEmpty } from "lodash-es";
import type { BassLayer } from "../../types/index.ts";
import type { LayerOptions } from "./layer-context.ts";
import { CoreUtils } from "../../utilities/core-utils.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { PatternEngine } from "../pattern-engine.ts";
import { SamplePools } from "../sample-pools.ts";
import { eachBar } from "./layer-context.ts";

const BASS_SALT = 17;

class Bass {
    static compose(options: LayerOptions<BassLayer>): SampleTrigger[] {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const pattern =
            layer.patterns[
                CoreUtils.randomFromInterval(
                    0,
                    layer.patterns.length - 1,
                    context.seed + BASS_SALT
                )
            ];

        if (pattern == null) {
            return [];
        }

        const progression = context.chordProgression;

        if (isEmpty(progression)) {
            return [];
        }

        const bassPool = SamplePools.bass(library, station);
        const sample = new SeededRandom(context.seed + BASS_SALT + 1).pick(
            bassPool
        );

        if (sample == null) {
            return [];
        }

        // rootPitch is only a fallback for samples prep could not read a pitch
        // off.
        const rootPitch = sample.pitch ?? layer.rootPitch ?? "C";

        eachBar(sections, "bass", (measure) => {
            const scaleDegree = progression[measure % progression.length];
            const root = context.notesInScale[scaleDegree - 1];

            if (root == null) {
                return;
            }

            triggers.push(
                ...PatternEngine.toTriggers({
                    barOffset: startMeasure + measure,
                    layer: "bass",
                    pattern,
                    sampleId: sample.id,
                    subdiv: layer.subdiv,
                    transpose: semitonesBetween(rootPitch, root),
                    volume: layer.volume,
                })
            );
        });

        return triggers;
    }
}

function semitonesBetween(from: string, to: string): number {
    const interval = Tonal.Interval.distance(`${from}3`, `${to}3`);

    return Tonal.Interval.semitones(interval) ?? 0;
}

export { Bass };
