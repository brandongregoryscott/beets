import type { Playlist, Station } from "@beets/common";
import { PlaylistDocument, StationDocument } from "@beets/common";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiQueries } from "@/services/api-queries";
import { PlaylistsService } from "@/services/playlists-service";
import { StationsService } from "@/services/stations-service";

type StationDraft = { playlist: Playlist; station: Station };

function useStationEditor() {
    const queryClient = useQueryClient();
    const stations = useQuery(ApiQueries.stations);
    const playlists = useQuery(ApiQueries.playlists);
    const songs = useQuery(ApiQueries.songs);
    const queries = [stations, playlists, songs];
    const [station, setStation] = useState<Station>();
    const [playlist, setPlaylist] = useState<Playlist>();
    const [token, setToken] = useState("");

    const save = useMutation({
        mutationFn: async (draft: StationDraft) => {
            const nextPlaylist = PlaylistDocument.parse({
                ...draft.playlist,
                name: draft.playlist.name.trim(),
            });
            const nextStation = StationDocument.parseStation({
                ...draft.station,
                epochMs: Date.now(),
                name: draft.station.name.trim(),
                playlistId: draft.playlist.id,
                slug: draft.station.slug.trim(),
            });
            const savedPlaylist = await PlaylistsService.save(
                nextPlaylist,
                token
            );

            setPlaylist(savedPlaylist);

            queryClient.setQueryData(
                ApiQueries.playlists.queryKey,
                (current = []) => replaceById(current, savedPlaylist)
            );

            try {
                return await StationsService.save(nextStation, token);
            } catch (failure) {
                const detail =
                    failure instanceof Error
                        ? failure.message
                        : String(failure);

                throw new Error(
                    `Playlist saved, but the station could not be saved. ${detail} Fix the station and save again.`,
                    { cause: failure }
                );
            }
        },
        networkMode: "always",
        onSuccess: (saved) => {
            setStation(saved);

            queryClient.setQueryData(
                ApiQueries.stations.queryKey,
                (current = []) =>
                    // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
                    replaceById(current, saved).sort((left, right) =>
                        left.name.localeCompare(right.name)
                    )
            );
        },
    });

    function edit(nextStation?: Station, nextPlaylist?: Playlist) {
        setStation(nextStation);
        setPlaylist(nextPlaylist);
        save.reset();
    }

    function handleNew() {
        const id = crypto.randomUUID().replaceAll("-", "").slice(0, 15);
        const playlistId = crypto.randomUUID().replaceAll("-", "").slice(0, 15);

        edit(
            { epochMs: Date.now(), id, name: "", playlistId, slug: "" },
            { id: playlistId, name: "", songIds: [] }
        );
    }

    function handleSelect(id: string) {
        const selected = stations.data?.find((entry) => entry.id === id);

        edit(
            selected,
            playlists.data?.find((entry) => entry.id === selected?.playlistId)
        );
    }

    function handleSave() {
        if (station != null && playlist != null) {
            save.mutate({ playlist, station });
        }
    }

    function handleReload() {
        edit();

        queries.forEach((query) => void query.refetch());
    }

    // An edit must start from saved data, so cached lists are not shown early.
    const loading = queries.some((query) => query.isFetching);
    const loadError = queries.find((query) => query.error != null)?.error;
    const missingPlaylist =
        station != null && playlist == null
            ? "This station's playlist is missing"
            : undefined;

    return {
        busy: save.isPending,
        error: loading
            ? undefined
            : (save.error?.message ?? loadError?.message ?? missingPlaylist),
        handleNew,
        handleReload,
        handleSave,
        handleSelect,
        loading,
        message: save.isSuccess
            ? "Saved. Restart the local API and reload listeners to activate this playlist."
            : undefined,
        playlist,
        setPlaylist,
        setStation,
        setToken,
        songs: songs.data ?? [],
        station,
        stations: stations.data ?? [],
        token,
    };
}

function replaceById<T extends { id: string }>(entries: T[], saved: T): T[] {
    return [...entries.filter((entry) => entry.id !== saved.id), saved];
}

export { useStationEditor };
