import type { Playlist } from "./playlist.js";
import type { Sample } from "./sample.js";
import type { Song } from "./song.js";
import type { Station } from "./station.js";

/** Loaded once per API lifetime. Songs follow playlist order, including repeats. */
type StationSnapshot = {
    playlist: Playlist;
    samples: Sample[];
    songs: Song[];
    station: Station;
};

export type { StationSnapshot };
