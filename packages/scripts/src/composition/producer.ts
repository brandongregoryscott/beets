import type {
    PreparedSample,
    Track,
    SampleTrigger,
    TrackAmbience,
    Sample,
    Song,
    SongLayer,
} from "@beets/common";
import { SongDocument, TrackCompiler } from "@beets/common";
import { clamp, isString, sortBy, uniq, isEmpty } from "lodash-es";
import { randomBytes } from "node:crypto";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import type { TheoryContext } from "./music-theory.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { Arrangement } from "./arrangement.ts";
import { Layers } from "./layers.ts";
import { MusicTheory } from "./music-theory.ts";

type ProduceOptions = {
    /** The station's library, keyed by sample id */
    library: Record<string, PreparedSample>;

    seed: TrackSeed;

    station: StationConfig;
};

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

type GenerateSongOptions = {
    samples: Sample[];
    seed: TrackSeed;
    station: StationConfig;
};

class Producer {
    /** A layer the station omits contributes nothing. */
    static compose(options: ComposeOptions): Composition {
        const { station } = options;
        const { ambience, bass, chops, drums, fx, loops } = station.layers;
        const layerOptions = {
            ...options,
            sections: Arrangement.buildSections({
                mainLength: options.totalMeasures,
                sections: station.sections,
            }),
        };
        const triggers = [
            ...(drums == null
                ? []
                : Layers.drums({ ...layerOptions, layer: drums })),
            ...(bass == null
                ? []
                : Layers.bass({ ...layerOptions, layer: bass })),
            ...(chops == null
                ? []
                : Layers.chops({ ...layerOptions, layer: chops })),
            ...(fx == null ? [] : Layers.fx({ ...layerOptions, layer: fx })),
            ...(loops == null
                ? []
                : Layers.loops({ ...layerOptions, layer: loops })),
        ];
        const beds =
            ambience == null
                ? []
                : Layers.ambience({ ...layerOptions, layer: ambience });

        return {
            ambience: beds,
            sampleIds: uniq(
                [...triggers, ...beds].map(({ sampleId }) => sampleId)
            ),
            triggers: sortBy(triggers, (trigger) => barsBeats(trigger.time)),
        };
    }

    static generateSong(parameter: GenerateSongOptions): Song {
        const { samples, seed, station } = parameter;

        const { arrangement, track } = Producer.produce({
            library: Producer.generationLibrary(samples),
            seed,
            station,
        });
        const compiled = TrackCompiler.compile(track);
        const byName = new Map(
            samples.map((sample) => [sample.name, sample.id])
        );

        const sampleId = (name: string): string => {
            const id = byName.get(name);

            if (id == null) {
                throw new Error(`Sample has not been uploaded: ${name}`);
            }

            return id;
        };

        const layers = new Map<string, SongLayer>();

        compiled.triggers.forEach((trigger, index) => {
            let layer = layers.get(trigger.layer);

            if (layer == null) {
                layer = {
                    events: [],
                    gain: 1,
                    id: trigger.layer,
                    name: trigger.layer,
                };
                layers.set(trigger.layer, layer);
            }

            layer.events.push({
                atBeat: (trigger.time * track.bpm) / 60,
                ...(trigger.duration == null
                    ? {}
                    : { durationSeconds: trigger.duration }),
                fadeInSeconds: trigger.fadeIn,
                fadeOutSeconds: trigger.fadeOut,
                id: `event-${index}`,
                offsetSeconds: trigger.offset,
                playbackRate: trigger.rate,
                sampleId: sampleId(trigger.sampleId),
                velocity: trigger.velocity,
            });
        });

        if (isEmpty(compiled.triggers)) {
            throw new Error("Generated song contains no music");
        }

        return SongDocument.parse({
            definition: {
                ambience: compiled.ambience.map((bed) => ({
                    fadeSeconds: bed.fadeSeconds,
                    gain: bed.volume,
                    sampleId: sampleId(bed.sampleId),
                })),
                beatsPerBar: 4,
                bpm: track.bpm,
                fadeOutSeconds: track.fadeOutDuration,
                key: track.key,
                layers: [...layers.values()],
                lengthBeats: track.numMeasures * 4,
                mode: track.mode,
                schemaVersion: 1,
                sections: Arrangement.buildSections({
                    mainLength: arrangement.mainLength,
                    sections: station.sections,
                }).map((section, index) => ({
                    id: `section-${index}`,
                    lengthBeats: section.bars * 4,
                    name: section.name,
                    startBeat:
                        (arrangement.introLength + section.startMeasure) * 4,
                })),
            },
            id: randomBytes(8).toString("hex").slice(0, 15),
            title: track.title,
        });
    }

    /** Keep source names inside generation; persisted events reference DB sample IDs. */
    static generationLibrary(
        samples: Sample[]
    ): Record<string, PreparedSample> {
        return Object.fromEntries(
            samples.map((sample) => [
                sample.name,
                {
                    ...sample.metadata,
                    file: sample.audioUrl,
                    id: sample.name,
                },
            ])
        );
    }

    /** Deterministically produces a Track from a TrackSeed and a station. */
    static produce(options: ProduceOptions) {
        const { library, seed, station } = options;

        const theoryContext = MusicTheory.resolve(seed);
        const arrangement = Arrangement.forContext(theoryContext, station);

        const bpm = resolveBpm(seed.bpm, station);
        const composition = Producer.compose({
            bpm,
            context: theoryContext,
            library,
            startMeasure: arrangement.introLength,
            station,
            totalMeasures: arrangement.mainLength,
        });

        const hash = SeededRandom.hashString(seed.id);
        const track: Track = {
            ...composition,
            bpm,
            fadeOutDuration: station.fadeOutDuration,
            id: seed.id,
            key: theoryContext.tonic,
            mode: theoryContext.mode,
            numMeasures: arrangement.numMeasures,
            swing: station.layers.drums?.swing ?? 0,
            title: SongDocument.generateTitle(() => SeededRandom.random(hash)),
        };

        return { arrangement, track };
    }
}

/** Clamp requested tempo to the station's repitch tolerance. */
function resolveBpm(requested: number, parameter: StationConfig): number {
    const { bpm, repitchTolerance } = parameter;

    return (
        Math.round(
            clamp(
                requested,
                bpm * (1 - repitchTolerance),
                bpm * (1 + repitchTolerance)
            ) * 100
        ) / 100
    );
}

/** Rough ordering key; exact scheduling is the transport's job. */
function barsBeats(time: SampleTrigger["time"]): number {
    if (!isString(time)) {
        return 0;
    }

    const [bars = 0, beats = 0, sixteenths = 0] = time.split(":").map(Number);

    return bars * 16 + beats * 4 + sixteenths;
}

export { Producer };
