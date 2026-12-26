import type { SongLayer } from "../types/song-layer.js";
import type { CompiledTrigger } from "./compiled-trigger.js";
import type { Track, TrackAmbience } from "./track.js";

type SongLayerMix = Pick<SongLayer, "gain" | "id" | "sampleGains">;

/** Playback values are explicit; musical swing and transposition are baked in. */
type CompiledTrack = {
    ambience: ({ fadeSeconds: number } & TrackAmbience)[];
    durationSeconds: number;
    /** When present, trigger velocities are unmixed and audio applies these gains. */
    layerMix?: readonly SongLayerMix[];
    swing: 0;
    triggers: CompiledTrigger[];
} & Omit<
    Track,
    | "ambience"
    | "durationSeconds"
    | "samples"
    | "stationId"
    | "swing"
    | "triggers"
>;

export type { CompiledTrack, SongLayerMix };
