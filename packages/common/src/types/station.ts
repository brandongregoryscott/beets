/** Generation recipes remain local; this record describes a live broadcast. */
type Station = {
    epochMs: number;
    id: string;
    name: string;
    playlistId: string;
    slug: string;
};

export type { Station };
