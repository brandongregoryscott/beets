import type { SampleTrigger } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { StationConfig } from "../../types/station.ts";
import type { LayerOptions } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { PatternEngine } from "../pattern-engine.ts";
import { SamplePools } from "../sample-pools.ts";
import { TICKS_PER_STEP } from "./layer-context.ts";

const FX_SALT = 67;

const OFF_STEPS = [2, 4, 6, 7, 8, 10, 12, 14];

class Fx {
    static compose(
        options: LayerOptions<NonNullable<StationConfig["layers"]["fx"]>>
    ): SampleTrigger[] {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;
        const pool = SamplePools.fx(library, station);

        if (isEmpty(pool)) {
            return [];
        }

        const random = new SeededRandom(context.seed + FX_SALT);

        const place = (measure: number, step: number): void => {
            const sample = random.pick(pool);

            if (sample == null) {
                return;
            }

            triggers.push({
                layer: "fx",
                offset: 0,
                sampleId: sample.id,
                time: PatternEngine.tickToTransportTime(
                    step * TICKS_PER_STEP,
                    startMeasure + measure
                ),
                velocity: (layer.volume ?? 1) * (0.75 + random.next() * 0.25),
            });
        };

        for (const section of sections) {
            if (!section.layers.includes("fx")) {
                continue;
            }

            if (random.next() < (layer.onSection ?? 0.5)) {
                place(section.startMeasure, 0);
            }

            for (let bar = 0; bar < section.bars; bar += 1) {
                if (random.next() < (layer.perBar ?? 0.1)) {
                    place(
                        section.startMeasure + bar,
                        OFF_STEPS[random.nextInt(0, OFF_STEPS.length - 1)]
                    );
                }
            }
        }

        return triggers;
    }
}

export { Fx };
