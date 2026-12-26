import { isEmpty, isNumber, isString, sortBy } from "lodash-es";
import type { Song } from "../types/song.js";
import type { CompiledTrack } from "./compiled-track.js";
import type { CompiledTrigger } from "./compiled-trigger.js";
import type { Track } from "./track.js";
import { SongDocument } from "../song-document.js";

type SongPlaybackOptions = { liveMix?: boolean };

/** Resolves generated tracks and saved songs into explicit playback values. */
class TrackCompiler {
    /**
     * Converts musical events into explicit playback values without audio, files,
     * or sample selection. Callers retain their input; mute/solo filters the result.
     */
    static compile(track: CompiledTrack | Track): CompiledTrack {
        return {
            ...track,
            ambience: track.ambience.map((bed) => ({
                ...bed,
                fadeSeconds: bed.fadeSeconds ?? 30 / track.bpm,
            })),
            durationSeconds:
                track.durationSeconds ??
                Math.ceil(((track.numMeasures * 4) / track.bpm) * 60),
            swing: 0,
            triggers: sortBy(
                track.triggers.map<CompiledTrigger>(({ layer, ...trigger }) => {
                    if (layer == null || isEmpty(layer)) {
                        throw new Error(
                            "Cannot compile a trigger without a layer"
                        );
                    }

                    return {
                        ...trigger,
                        fadeIn:
                            trigger.fadeIn ?? (trigger.offset > 0 ? 0.004 : 0),
                        fadeOut:
                            trigger.fadeOut ??
                            (trigger.duration != null ? 0.012 : 0),
                        layer,
                        rate:
                            (trigger.rate ?? 1) *
                            1.059463094359295 ** (trigger.transpose ?? 0),
                        time: TrackCompiler.secondsFor(
                            trigger.time,
                            track.bpm,
                            track.swing
                        ),
                        transpose: 0,
                    };
                }),
                (trigger) => trigger.time
            ),
        };
    }

    /** Live previews carry mix levels separately so they can change during playback. */
    static compileSong(input: Song, options: SongPlaybackOptions = {}) {
        const { liveMix = false } = options;
        const song = SongDocument.parse(input);
        const { definition } = song;

        return {
            ambience: definition.ambience.map((bed) => ({
                fadeSeconds: bed.fadeSeconds,
                sampleId: bed.sampleId,
                volume: bed.gain,
            })),
            bpm: definition.bpm,
            durationSeconds: SongDocument.durationSeconds(definition),
            fadeOutDuration: definition.fadeOutSeconds,
            id: song.id,
            key: definition.key,
            ...(liveMix && {
                layerMix: definition.layers.map(
                    ({ gain, id, sampleGains }) => ({
                        gain,
                        id,
                        sampleGains,
                    })
                ),
            }),
            mode: definition.mode,
            numMeasures: definition.lengthBeats / definition.beatsPerBar,
            sampleIds: SongDocument.sampleIds(definition),
            swing: 0 as const,
            title: song.title,
            triggers: sortBy(
                definition.layers.flatMap((layer) =>
                    layer.events.map((event) => ({
                        duration: event.durationSeconds,
                        fadeIn: event.fadeInSeconds,
                        fadeOut: event.fadeOutSeconds,
                        layer: layer.id,
                        offset: event.offsetSeconds,
                        rate: event.playbackRate,
                        sampleId: event.sampleId,
                        time: (event.atBeat * 60) / definition.bpm,
                        transpose: 0 as const,
                        velocity: liveMix
                            ? event.velocity
                            : event.velocity *
                              layer.gain *
                              (layer.sampleGains?.[event.sampleId] ?? 1),
                    }))
                ),
                (left) => left.time
            ),
        };
    }

    /** Bake Tone's 16th swing into seconds; the runtime transport has no swing. */
    static secondsFor(time: unknown, bpm: number, swing = 0): number {
        if (isNumber(time)) {
            return time;
        }

        if (!isString(time) || !/^\d+:\d+:\d+(\.\d+)?$/.test(time)) {
            throw new Error(`Unsupported generated time: ${String(time)}`);
        }

        const [bars, beats, sixteenths] = time.split(":").map(Number);
        const quarters = bars * 4 + beats + sixteenths / 4;
        const ticksPerBeat = 192;
        const swingCycleTicks = ticksPerBeat / 2;
        const ticks = Math.round(quarters * ticksPerBeat);
        const progress = (ticks % swingCycleTicks) / swingCycleTicks;
        const isSwingPosition =
            ticks % ticksPerBeat !== 0 && ticks % swingCycleTicks !== 0;
        const delay = isSwingPosition
            ? Math.sin(progress * Math.PI) * swing * (0.5 / 3)
            : 0;

        return ((ticks / ticksPerBeat + delay) * 60) / bpm;
    }
}

export { TrackCompiler };
export type { SongPlaybackOptions };
