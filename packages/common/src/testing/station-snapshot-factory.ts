import { Factory } from "fishery";
import type { StationSnapshot } from "../types/station-snapshot.js";
import { isolateBuild } from "./isolate-build.js";
import { PlaylistFactory } from "./playlist-factory.js";
import { SongFactory } from "./song-factory.js";
import { StationFactory } from "./station-factory.js";

type SnapshotTransient = { repeatFirstSong?: boolean };

const StationSnapshotFactory = Factory.define<
    StationSnapshot,
    SnapshotTransient
>(({ associations, params, transientParams }) => {
    const songs = associations.songs ??
        params.songs ?? [SongFactory.build({ definition: { layers: [] } })];
    const songIds = songs.map(({ id }) => id);
    const [firstSongId] = songIds;
    const playlist =
        associations.playlist ??
        PlaylistFactory.build({
            ...params.playlist,
            songIds:
                params.playlist?.songIds ??
                (transientParams.repeatFirstSong === true && firstSongId != null
                    ? [...songIds, firstSongId]
                    : songIds),
        });

    return {
        playlist,
        samples: [],
        songs,
        station: StationFactory.build({ playlistId: playlist.id }),
    };
})
    .afterBuild((snapshot) => {
        // Fishery has applied the final playlist and songs by this point.
        const songsById = new Map(
            snapshot.songs.map((song) => [song.id, song])
        );

        snapshot.songs = snapshot.playlist.songIds.map((id) => {
            const song = songsById.get(id);

            if (song == null) {
                throw new Error(
                    `Missing Song ${id} in station snapshot factory`
                );
            }

            return song;
        });
    })
    .afterBuild(isolateBuild);

export { StationSnapshotFactory };
