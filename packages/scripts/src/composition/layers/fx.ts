import type { SampleTrigger } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { StationConfig } from "../../types/station.ts";
import type { LayerOptions } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { PatternEngine } from "../pattern-engine.ts";
import { SamplePools } from "../sample-pools.ts";
import { TICKS_PER_STEP } from "./layer-context.ts";

type FxPlacement = {
    measure: number;
    sampleId: string;
    step: number;
    velocity: number;
};

const FX_SALT = 67;

const OFF_STEPS = [2, 4, 6, 7, 8, 10, 12, 14];

class Fx {
    static compose(
        options: LayerOptions<NonNullable<StationConfig["layers"]["fx"]>>
    ): SampleTrigger[] {
        const { context, layer, library, sections, startMeasure, station } =
            options;
        const pool = SamplePools.fx(library, station);
        const hits: FxPlacement[] = [];

        if (isEmpty(pool)) {
            return [];
        }

        const random = new SeededRandom(context.seed + FX_SALT);

        const place = (measure: number, step: number): void => {
            const sample = random.pick(pool);

            if (sample == null) {
                return;
            }

            hits.push({
                measure,
                sampleId: sample.id,
                step,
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

        return hits.map((hit) => ({
            layer: "fx",
            offset: 0,
            sampleId: hit.sampleId,
            time: PatternEngine.tickToTransportTime(
                hit.step * TICKS_PER_STEP,
                startMeasure + hit.measure
            ),
            velocity: hit.velocity,
        }));
    }
}

export { Fx };
