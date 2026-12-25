import { isEmpty, isNumber, isString, omit, sortBy } from "lodash-es";
import type { CompiledTrack } from "./compiled-track.js";
import type { CompiledTrigger } from "./compiled-trigger.js";
import type { Track } from "./track.js";

/**
 * Converts musical events into explicit playback values without audio, files,
 * or sample selection. Callers retain their input; mute/solo filters the result.
 */
function compileTrack(track: CompiledTrack | Track): CompiledTrack {
    const playback =
        "stationId" in track ? omit(track, ["samples", "stationId"]) : track;

    return {
        ...playback,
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
                    throw new Error("Cannot compile a trigger without a layer");
                }

                return {
                    ...trigger,
                    fadeIn: trigger.fadeIn ?? (trigger.offset > 0 ? 0.004 : 0),
                    fadeOut:
                        trigger.fadeOut ??
                        (trigger.duration != null ? 0.012 : 0),
                    layer,
                    rate:
                        (trigger.rate ?? 1) *
                        1.059463094359295 ** (trigger.transpose ?? 0),
                    time: secondsFor(trigger.time, track.bpm, track.swing),
                    transpose: 0,
                };
            }),
            (trigger) => trigger.time
        ),
    };
}

/** Bake Tone's 16th swing into seconds; the runtime transport has no swing. */
function secondsFor(time: unknown, bpm: number, swing = 0): number {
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

export { compileTrack, secondsFor };
