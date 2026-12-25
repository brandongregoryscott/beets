/** Server-authoritative slot times; browsers never calculate playlist rotation. */
type StationPosition = {
    epochMs: number;
    playlistId: string;
    position: {
        endsAtMs: number;
        playlistIndex: number;
        songId: string;
        startsAtMs: number;
    } | null;
    serverNowMs: number;
    stationId: string;
};

export type { StationPosition };
