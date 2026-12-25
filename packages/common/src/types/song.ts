import type { SongDefinition } from "./song-definition.js";

/** Stable identity, independent of generation seeds and sample filenames. */
type Song = {
    definition: SongDefinition;
    id: string;
    title: string;
};

export type { Song };
