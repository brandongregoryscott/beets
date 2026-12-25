import { sortBy } from "lodash-es";
import type { Song } from "./types/song.js";
import { SongDocument } from "./song-document.js";

type SongPlaybackOptions = { liveMix?: boolean };

class SongPlayback {
    /** Live previews carry mix levels separately so they can change during playback. */
    static compile(input: Song, options: SongPlaybackOptions = {}) {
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
}

export { SongPlayback };
export type { SongPlaybackOptions };
