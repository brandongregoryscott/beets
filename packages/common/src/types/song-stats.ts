/** Aggregate stats returned by the application HTTP interface. */
type SongStats = {
    dislikes: number;
    likes: number;
    listens: number;
    songId: string;
};

export type { SongStats };
