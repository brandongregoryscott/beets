import type { SampleTrigger } from "@beets/common";
import type { LoopsLayer } from "../../types/index.ts";
import type { LoopChoice } from "../../types/production-preview.ts";
import type { LayerOptions, LayerResult } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { SamplePools } from "../sample-pools.ts";

const LOOP_SALT = 41;

class Loops {
    static compose(
        options: LayerOptions<LoopsLayer>
    ): LayerResult<LoopChoice> | undefined {
        const triggers: SampleTrigger[] = [];
        const {
            bpm,
            context,
            layer,
            library,
            sections,
            startMeasure,
            station,
        } = options;

        // Loops are not transposed at playback, so one must already share the
        // track's parent scale.
        const candidates = SamplePools.loops(library, station, context);

        const loop = new SeededRandom(context.seed + LOOP_SALT).pick(
            candidates
        );
        const loopBars = loop?.bars;

        if (loop == null || loopBars == null) {
            return undefined;
        }

        // Loops are rendered at the station's tempo; adjust the rate so they
        // fill the track's bars.
        const rate = bpm / station.bpm;

        let repeats = 0;

        sections
            .filter((section) => section.layers.includes("loops"))
            .forEach((section) => {
                // Aligned to the section, so a loop starts when its section
                // does rather than wherever the previous one left off
                for (
                    let bar = 0;
                    bar + loopBars <= section.bars;
                    bar += loopBars
                ) {
                    repeats++;
                    triggers.push({
                        layer: "loops",
                        offset: 0,
                        rate,
                        sampleId: loop.id,
                        time: `${startMeasure + section.startMeasure + bar}:0:0`,
                        velocity: layer.volume ?? 1,
                    });
                }
            });

        const preview: LoopChoice = {
            bars: loopBars,
            candidateCount: candidates.length,
            key: loop.key ?? context.tonic,
            rate,
            repeats,
            sampleId: loop.id,
        };

        return { preview, triggers };
    }
}

export { Loops };
