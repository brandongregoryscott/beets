import type { SampleTrigger } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { ChopsLayer } from "../../types/index.ts";
import type { ChopSequence } from "../../types/production-preview.ts";
import type { LayerOptions, LayerResult } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { ChopGenerator } from "../chop-generator.ts";
import { ChopProfiles } from "../chop-profiles.ts";
import { KeyCompatibility } from "../key-compatibility.ts";
import { PatternEngine } from "../pattern-engine.ts";
import { SamplePools } from "../sample-pools.ts";
import { eachBar, STEPS_PER_BAR, TICKS_PER_STEP } from "./layer-context.ts";

const CHOP_SALT = 29;

class Chops {
    static compose(
        options: LayerOptions<ChopsLayer>
    ): LayerResult<ChopSequence> | undefined {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const profile = ChopProfiles.forGenre(layer.genre);

        if (profile == null) {
            return undefined;
        }

        const candidates = SamplePools.chops(library, station.id, layer.group);

        // A source with no key is percussive, so it plays untransposed.
        const source = new SeededRandom(context.seed + CHOP_SALT).pick(
            candidates
        );
        const slices = source?.slices ?? [];

        if (source == null || isEmpty(slices)) {
            return undefined;
        }

        const transpose =
            KeyCompatibility.shiftFor(source, {
                key: context.tonic,
                mode: context.mode,
            }) ?? undefined;

        // Re-sequenced per section so the chops vary across a track.
        const rolls = new SeededRandom(context.seed + CHOP_SALT + 1);
        const sequences = sections.map(() =>
            ChopGenerator.generate({
                profile,
                random: rolls,
                sliceCount: slices.length,
                steps: STEPS_PER_BAR,
            })
        );

        const first = sections.findIndex((section) =>
            section.layers.includes("chops")
        );
        const preview: ChopSequence = {
            candidateCount: candidates.length,
            lanes: lanesFor(sequences[first] ?? [], slices.length),
            sampleId: source.id,
            sliceCount: slices.length,
            transpose,
        };

        eachBar(sections, "chops", (measure, sectionIndex) => {
            (sequences[sectionIndex] ?? []).forEach((hit) => {
                const offset = slices[hit.slice];

                if (offset == null) {
                    return;
                }

                triggers.push({
                    duration: sliceLength(slices, hit.slice, source.duration),
                    layer: "chops",
                    offset,
                    sampleId: source.id,
                    time: PatternEngine.tickToTransportTime(
                        hit.step * TICKS_PER_STEP,
                        startMeasure + measure
                    ),
                    transpose,
                    velocity: layer.volume ?? 1,
                });
            });
        });

        return { preview, triggers };
    }
}

function sliceLength(
    slices: number[],
    index: number,
    duration: number
): number {
    const start = slices[index];
    const next = slices[index + 1] ?? duration;

    return Math.max(0.01, next - start);
}

/** A lane per slice, one character per step. */
function lanesFor(
    hits: { slice: number; step: number }[],
    sliceCount: number
): Record<string, string> {
    return Object.fromEntries(
        Array.from({ length: sliceCount }, (_unused, slice) => [
            `slice ${String(slice + 1)}`,
            Array.from({ length: STEPS_PER_BAR }, (_step, step) =>
                hits.some((hit) => hit.slice === slice && hit.step === step)
                    ? "x"
                    : "-"
            ).join(""),
        ])
    );
}

export { Chops };
