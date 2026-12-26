import type { Sample, Song, SongLayer, PreparedSample } from "@beets/common";
import { SongDocument, TrackCompiler } from "@beets/common";
import { isEmpty } from "lodash-es";
import { randomBytes } from "node:crypto";
import type { StationConfig, TrackSeed } from "../types/index.ts";
import { Producer } from "./producer.ts";
import { SectionPlan } from "./section-plan.ts";

type GenerateSongOptions = {
    samples: Sample[];
    seed: TrackSeed;
    station: StationConfig;
};

function generateSong(parameter: GenerateSongOptions): Song {
    const { samples, seed, station } = parameter;

    const { arrangement, track } = Producer.produce({
        library: generationLibrary(samples),
        seed,
        station,
    });
    const compiled = TrackCompiler.compile(track);
    const byName = new Map(samples.map((sample) => [sample.name, sample.id]));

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
            sections: SectionPlan.build({
                mainLength: arrangement.mainLength,
                sections: station.sections,
            }).map((section, index) => ({
                id: `section-${index}`,
                lengthBeats: section.bars * 4,
                name: section.name,
                startBeat: (arrangement.introLength + section.startMeasure) * 4,
            })),
        },
        id: randomBytes(8).toString("hex").slice(0, 15),
        title: track.title,
    });
}

/** Keep source names inside generation; persisted events reference DB sample IDs. */
function generationLibrary(samples: Sample[]): Record<string, PreparedSample> {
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

export { generateSong, generationLibrary };
