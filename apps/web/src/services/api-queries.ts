import { queryOptions } from "@tanstack/react-query";
import { PlaylistsService } from "./playlists-service";
import { SamplesService } from "./samples-service";
import { SongsService } from "./songs-service";
import { StationsService } from "./stations-service";

/** Report failures at once, and never refetch underneath an open editor. */
const shared = {
    networkMode: "always",
    refetchOnWindowFocus: false,
    retry: false,
} as const;

/** Admin queries, defined together so that every screen shares one cache. */
const ApiQueries = {
    playlists: queryOptions({
        ...shared,
        queryFn: (parameter) => {
            const { signal } = parameter;

            return PlaylistsService.list(signal);
        },
        queryKey: ["playlists"],
    }),
    samples: queryOptions({
        ...shared,
        queryFn: (parameter) => {
            const { signal } = parameter;

            return SamplesService.list(signal);
        },
        queryKey: ["samples"],
    }),
    song: (songId: string) =>
        queryOptions({
            ...shared,
            // An edit must start from the saved song, not from a cached copy.
            gcTime: 0,
            queryFn: (parameter) => {
                const { signal } = parameter;

                return SongsService.load(songId, signal);
            },
            queryKey: ["songs", songId],
        }),
    songs: queryOptions({
        ...shared,
        queryFn: (parameter) => {
            const { signal } = parameter;

            return SongsService.list(signal);
        },
        queryKey: ["songs"],
    }),
    stations: queryOptions({
        ...shared,
        queryFn: (parameter) => {
            const { signal } = parameter;

            return StationsService.list(signal);
        },
        queryKey: ["stations"],
    }),
};

export { ApiQueries };
