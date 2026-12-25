import type { PreparedSample } from "./prepared-sample.js";
import type { ResolvedSamples } from "./resolved-samples.js";
import type { SampleTrigger } from "./sample-trigger.js";

/** A sample looped freely underneath the whole track. */
type TrackAmbience = {
    fadeSeconds?: number;
    sampleId: string;

    /** Linear gain; ambience sits well below the music */
    volume: number;
};

/** Everything needed to play one piece of music, in 4/4. */
type Track = {
    /** Samples looped under the whole track */
    ambience: TrackAmbience[];
    /** Sample metadata and playback URLs resolved from database records. */
    assets?: Record<string, PreparedSample>;
    /** Tempo in BPM. May differ from the station's canonical tempo, within its
     * repitch tolerance, in which case playback rate absorbs the difference. */
    bpm: number;

    durationSeconds?: number;

    /** Number of seconds to fade out at the end */
    fadeOutDuration: number;

    id: string;

    /** Root note, such as Db. */
    key: string;

    mode: string;

    /** Number of measures; each measure contains four beats */
    numMeasures: number;

    /** Every sample this track needs loaded before it can play */
    sampleIds: string[];

    /** Which sample each layer resolved to, for display and provenance. */
    samples: ResolvedSamples;

    /** Station that generated this track */
    stationId: string;

    /** Sixteenth-note swing from 0 to 1, resolved during compilation. */
    swing: number;

    title: string;

    /** Every sound event, ordered by time */
    triggers: SampleTrigger[];
};

export type { Track, TrackAmbience };
