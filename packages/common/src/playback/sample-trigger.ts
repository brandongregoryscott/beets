/** Plays a region of a buffer at a time and velocity, optionally transposed. */
type SampleTrigger = {
    /** Seconds to play for; undefined plays to the end of the buffer */
    duration?: number;
    /** Explicit seconds in compiled playback. */
    fadeIn?: number;
    fadeOut?: number;
    layer?: string;

    /** Seconds into the buffer; 0 for a whole-file one-shot */
    offset: number;

    /**
     * Extra playback-rate multiplier that matches a sample's tempo to the
     * track's.
     */
    rate?: number;

    /** Sample id, as keyed in the library manifest */
    sampleId: string;

    /** Musical bars:beats:sixteenths during composition; seconds after compilation. */
    time: number | string;

    /** Semitones to shift; drives playbackRate, so it changes length too */
    transpose?: number;

    /** 0-1 */
    velocity: number;
};

export type { SampleTrigger };
