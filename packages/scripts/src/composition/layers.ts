import type {
    PreparedSample,
    TrackAmbience,
    SampleTrigger,
} from "@beets/common";
import * as Tonal from "@tonaljs/tonal";
import { isEmpty, sortBy } from "lodash-es";
import type {
    StationConfig,
    AmbienceLayer,
    BassLayer,
    ChopsLayer,
    DrumsLayer,
    LoopsLayer,
} from "../types/index.ts";
import type { Section } from "./arrangement.ts";
import type { TheoryContext } from "./music-theory.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { ChopPatterns } from "./chop-patterns.ts";
import { DrumPatterns } from "./drum-patterns.ts";
import { MusicTheory } from "./music-theory.ts";
import { PatternEngine } from "./pattern-engine.ts";
import { SamplePools } from "./sample-pools.ts";

type LayerOptions<TLayer> = {
    bpm: number;
    context: TheoryContext;
    layer: TLayer;
    library: Record<string, PreparedSample>;
    sections: Section[];
    startMeasure: number;
    station: StationConfig;
};

type HitsOptions = {
    barOffset: number;
    humanize: number;
    layerVolume?: number;
    pattern: string;
    random: SeededRandom;
    sampleId: string;
    subdiv?: string;
};

/** One bar of sixteenths; the unit generated patterns cover. */
const STEPS_PER_BAR = 16;

/** PatternEngine uses 128 ticks per quarter. */
const TICKS_PER_STEP = 32;

const AMBIENCE_SALT = 61;

const BASS_SALT = 17;

const CHOP_SALT = 29;

const DRUM_SALT = 13;

const ROLE_SALT_STRIDE = 7;

const FX_SALT = 67;

const OFF_STEPS = [2, 4, 6, 7, 8, 10, 12, 14];

const LOOP_SALT = 41;

/** Turns each layer a station declares into playable events. */
class Layers {
    /** Beds loop independently of section rhythms. */
    static ambience(
        options: Pick<
            LayerOptions<AmbienceLayer>,
            "context" | "layer" | "library" | "station"
        >
    ): TrackAmbience[] {
        const { context, layer, library, station } = options;
        const volume = layer.volume ?? 1;

        if (!isEmpty(layer.sampleIds ?? [])) {
            return (layer.sampleIds ?? []).map((sampleId) => ({
                sampleId,
                volume,
            }));
        }

        // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
        const candidates = Object.values(library)
            .filter(
                (sample) =>
                    sample.type === "ambience" &&
                    sample.id.startsWith(`${station.id}/`) &&
                    (layer.group == null || sample.group === layer.group)
            )
            .sort((left, right) => left.id.localeCompare(right.id));

        const chosen = new SeededRandom(context.seed + AMBIENCE_SALT).pick(
            candidates
        );

        return chosen == null ? [] : [{ sampleId: chosen.id, volume }];
    }

    static bass(options: LayerOptions<BassLayer>): SampleTrigger[] {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const pattern =
            layer.patterns[
                SeededRandom.randomFromInterval(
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

    static chops(options: LayerOptions<ChopsLayer>): SampleTrigger[] {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const profile = ChopPatterns.profileForGenre(layer.genre);

        if (profile == null) {
            return [];
        }

        const candidates = SamplePools.chops(library, station.id, layer.group);

        // A source with no key is percussive, so it plays untransposed.
        const source = new SeededRandom(context.seed + CHOP_SALT).pick(
            candidates
        );
        const slices = source?.slices ?? [];

        if (source == null || isEmpty(slices)) {
            return [];
        }

        const transpose =
            MusicTheory.shiftFor(source, {
                key: context.tonic,
                mode: context.mode,
            }) ?? undefined;

        // Re-sequenced per section so the chops vary across a track.
        const rolls = new SeededRandom(context.seed + CHOP_SALT + 1);
        const sequences = sections.map(() =>
            ChopPatterns.generate({
                profile,
                random: rolls,
                sliceCount: slices.length,
                steps: STEPS_PER_BAR,
            })
        );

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

        return triggers;
    }

    static drums(options: LayerOptions<DrumsLayer>): SampleTrigger[] {
        const triggers: SampleTrigger[] = [];
        const { context, layer, library, sections, startMeasure, station } =
            options;

        const profile = DrumPatterns.profileForGenre(layer.genre);

        if (profile == null) {
            return [];
        }

        const banked = SamplePools.drumRoles(library, station.id);
        // Sorted because each role's seed depends on its position.
        const roles = layer.roles ?? sortBy([...banked.keys()]);
        const playing = sections.filter((section) =>
            section.layers.includes("drums")
        );

        roles.forEach((role, roleIndex) => {
            const candidates = banked.get(role) ?? [];
            const roleProfile = DrumPatterns.profileForRole(profile, role);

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
                DrumPatterns.generate({
                    profile: roleProfile,
                    random: rolls,
                    steps: STEPS_PER_BAR,
                }),
                DrumPatterns.generate({
                    profile: roleProfile,
                    random: rolls,
                    steps: STEPS_PER_BAR,
                }),
            ];

            const fill = DrumPatterns.generateFill({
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

        return triggers;
    }

    static fx(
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

    static loops(options: LayerOptions<LoopsLayer>): SampleTrigger[] {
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
            return [];
        }

        // Loops are rendered at the station's tempo; adjust the rate so they
        // fill the track's bars.
        const rate = bpm / station.bpm;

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

        return triggers;
    }
}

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

function semitonesBetween(from: string, to: string): number {
    const interval = Tonal.Interval.distance(`${from}3`, `${to}3`);

    return Tonal.Interval.semitones(interval) ?? 0;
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
            DrumPatterns.velocityFor({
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

export { Layers };
