import type { Playlist, Song, Station } from "@beets/common";
import { PlaylistDocument, StationDocument } from "@beets/common";
import { useEffect, useState } from "react";
import { PlaylistsService } from "@/services/playlists-service";
import { SongsService } from "@/services/songs-service";
import { StationsService } from "@/services/stations-service";

function useStationEditor() {
    const [stations, setStations] = useState<Station[]>([]);
    const [playlists, setPlaylists] = useState<Playlist[]>([]);
    const [songs, setSongs] = useState<Song[]>([]);
    const [station, setStation] = useState<Station>();
    const [playlist, setPlaylist] = useState<Playlist>();
    const [token, setToken] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        Promise.all([
            StationsService.list(controller.signal),
            PlaylistsService.list(controller.signal),
            SongsService.list(controller.signal),
        ])
            .then(([loadedStations, loadedPlaylists, loadedSongs]) => {
                if (controller.signal.aborted) {
                    return;
                }

                setStations(loadedStations);
                setPlaylists(loadedPlaylists);
                setSongs(loadedSongs);
                setLoading(false);
            })
            .catch((failure: unknown) => {
                if (controller.signal.aborted) {
                    return;
                }

                setError(
                    failure instanceof Error ? failure.message : String(failure)
                );
                setLoading(false);
            });

        return () => controller.abort();
    }, [retry]);

    function handleNew() {
        const id = crypto.randomUUID().replaceAll("-", "").slice(0, 15);
        const playlistId = crypto.randomUUID().replaceAll("-", "").slice(0, 15);

        setStation({ epochMs: Date.now(), id, name: "", playlistId, slug: "" });
        setPlaylist({ id: playlistId, name: "", songIds: [] });
        setError("");
        setMessage("");
    }

    function handleSelect(id: string) {
        const selected = stations.find((entry) => entry.id === id);

        setStation(selected);
        setPlaylist(
            playlists.find((entry) => entry.id === selected?.playlistId)
        );
        setError("");
        setMessage("");

        if (
            selected != null &&
            !playlists.some((entry) => entry.id === selected.playlistId)
        ) {
            setError("This station's playlist is missing");
        }
    }

    async function handleSave() {
        if (station == null || playlist == null) {
            return;
        }

        setBusy(true);
        setError("");
        setMessage("");

        let playlistSaved = false;

        try {
            const nextPlaylist = PlaylistDocument.parse({
                ...playlist,
                name: playlist.name.trim(),
            });
            const nextStation = StationDocument.parseStation({
                ...station,
                epochMs: Date.now(),
                name: station.name.trim(),
                playlistId: playlist.id,
                slug: station.slug.trim(),
            });
            const savedPlaylist = await PlaylistsService.save(
                nextPlaylist,
                token
            );

            playlistSaved = true;
            setPlaylist(savedPlaylist);

            setPlaylists((current) => [
                ...current.filter((entry) => entry.id !== savedPlaylist.id),
                savedPlaylist,
            ]);

            const saved = await StationsService.save(nextStation, token);

            setStation(saved);

            setStations((current) =>
                // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
                [
                    ...current.filter((entry) => entry.id !== saved.id),
                    saved,
                ].sort((left, right) => left.name.localeCompare(right.name))
            );

            setMessage(
                "Saved. Restart the local API and reload listeners to activate this playlist."
            );
        } catch (failure) {
            const detail =
                failure instanceof Error ? failure.message : String(failure);

            setError(
                playlistSaved
                    ? `Playlist saved, but the station could not be saved. ${detail} Fix the station and save again.`
                    : detail
            );
        } finally {
            setBusy(false);
        }
    }

    function handleRetry() {
        setStation(undefined);
        setPlaylist(undefined);
        setMessage("");
        setError("");
        setLoading(true);

        setRetry((current) => current + 1);
    }

    return {
        busy,
        error,
        handleNew,
        handleRetry,
        handleSave,
        handleSelect,
        loading,
        message,
        playlist,
        playlists,
        setPlaylist,
        setStation,
        setToken,
        songs,
        station,
        stations,
        token,
    };
}

export { useStationEditor };
