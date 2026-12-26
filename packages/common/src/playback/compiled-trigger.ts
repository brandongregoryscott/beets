import type { SampleTrigger } from "./sample-trigger.js";

/** A playback event with seconds, rates and fades resolved by TrackCompiler. */
type CompiledTrigger = {
    fadeIn: number;
    fadeOut: number;
    layer: string;
    rate: number;
    time: number;
    transpose: 0;
} & SampleTrigger;

export type { CompiledTrigger };
