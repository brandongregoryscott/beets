import type { SampleTrigger } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { DrumsLayer } from "../../types/index.ts";
import type { DrumRow } from "../../types/production-preview.ts";
import type { LayerOptions, LayerResult } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";
import { DrumDynamics } from "../drum-dynamics.ts";
import { DrumGenerator } from "../drum-generator.ts";
import { DrumProfiles } from "../drum-profiles.ts";
import { PatternEngine } from "../pattern-engine.ts";
import { SamplePools } from "../sample-pools.ts";
import { STEPS_PER_BAR } from "./layer-context.ts";

type HitsOptions = {
    barOffset: number;
    humanize: number;
    layerVolume?: number;
    pattern: string;
    random: SeededRandom;
    sampleId: string;
    subdiv?: string;
};

const DRUM_SALT = 13;

const ROLE_SALT_STRIDE = 7;

class Drums {
    static compose(options: LayerOptions<DrumsLayer>): LayerResult<DrumRow[]> {
        const preview: DrumRow[] = [];
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const profile = DrumProfiles.forGenre(layer.genre);

        if (profile == null) {
            return { preview, triggers };
        }

        const banked = SamplePools.drumRoles(library, station.id);
        const roles = layer.roles ?? [...banked.keys()];
        const playing = sections.filter((section) =>
            section.layers.includes("drums")
        );

        roles.forEach((role, roleIndex) => {
            const candidates = banked.get(role) ?? [];
            const roleProfile = DrumProfiles.forRole(profile, role);

            if (isEmpty(candidates) || roleProfile == null) {
                return;
            }

            const salt = DRUM_SALT + roleIndex * ROLE_SALT_STRIDE;
            const sample = new SeededRandom(context.seed + salt).pick(
                candidates
            );

            if (sample == null) {
                return;
            }

            // Two patterns and a fill, rolled once and reused, so a track
            // sounds like one drummer.
            const rolls = new SeededRandom(context.seed + salt + 1);
            const patterns = [
                DrumGenerator.generate({
                    profile: roleProfile,
                    random: rolls,
                    steps: STEPS_PER_BAR,
                }),
                DrumGenerator.generate({
                    profile: roleProfile,
                    random: rolls,
                    steps: STEPS_PER_BAR,
                }),
            ];

            preview.push({
                candidateCount: candidates.length,
                pattern: patterns[0],
                role,
                sampleId: sample.id,
            });

            const fill = DrumGenerator.generateFill({
                profile: roleProfile,
                random: rolls,
                steps: STEPS_PER_BAR,
            });

            const dynamics = new SeededRandom(context.seed + salt + 2);

            playing.forEach((section, sectionIndex) => {
                for (let bar = 0; bar < section.bars; bar += 1) {
                    const isLastBar = bar === section.bars - 1;
                    const useFill =
                        isLastBar &&
                        section.bars > 1 &&
                        rolls.next() < (layer.fill ?? 0);
                    const pattern = useFill
                        ? fill
                        : patterns[
                              (sectionIndex + Math.floor(bar / 4)) %
                                  patterns.length
                          ];

                    triggers.push(
                        ...drumHits({
                            barOffset:
                                startMeasure + section.startMeasure + bar,
                            humanize: layer.humanize ?? 0,
                            layerVolume: layer.volume,
                            pattern,
                            random: dynamics,
                            sampleId: sample.id,
                            subdiv: layer.subdiv,
                        })
                    );
                }
            });
        });

        return { preview, triggers };
    }
}

function drumHits(options: HitsOptions): SampleTrigger[] {
    const {
        barOffset,
        humanize,
        layerVolume = 1,
        pattern,
        random,
        sampleId,
        subdiv,
    } = options;

    return PatternEngine.toTriggers({
        barOffset,
        layer: "drums",
        pattern,
        sampleId,
        subdiv,
    }).map((trigger) => ({
        ...trigger,
        velocity:
            trigger.velocity *
            layerVolume *
            DrumDynamics.velocityFor({
                humanize,
                random,
                step: stepOf(trigger.time),
                steps: STEPS_PER_BAR,
            }),
    }));
}

/** Sixteenth within the bar, from a bars:beats:sixteenths transport time. */
function stepOf(time: SampleTrigger["time"]): number {
    const [, beats, sixteenths] = String(time).split(":").map(Number);

    return beats * 4 + sixteenths;
}

export { Drums };
