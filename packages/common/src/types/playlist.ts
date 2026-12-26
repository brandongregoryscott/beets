/** JSON ordering preserves sequence, including deliberately repeated songs. */
type Playlist = {
    id: string;
    name: string;
    songIds: string[];
};

export type { Playlist };
