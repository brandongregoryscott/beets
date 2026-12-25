import type { SongEvent } from "./song-event.js";

type SongLayer = {
    events: SongEvent[];
    gain: number;
    id: string;
    name: string;
    /** Optional linear gains keyed by sample record ID. Omitted entries play at unity. */
    sampleGains?: Record<string, number>;
};

export type { SongLayer };
