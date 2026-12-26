/** Arrangement positions are beats; source regions and fades are seconds. */
type SongEvent = {
    atBeat: number;
    durationSeconds?: number;
    fadeInSeconds: number;
    fadeOutSeconds: number;
    id: string;
    offsetSeconds: number;
    playbackRate: number;
    sampleId: string;
    velocity: number;
};

export type { SongEvent };
