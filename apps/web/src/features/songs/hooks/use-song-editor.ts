import type { Sample, Song } from "@beets/common";
import type { SetStateAction } from "react";
import { SongDocument } from "@beets/common";
import { clamp, isEmpty, isFunction } from "lodash-es";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Player } from "@/audio/player";
import { SampleAudition } from "@/audio/sample-audition";
import { usePlayerSelector } from "@/hooks/use-player-state";
import { SamplesService } from "@/services/samples-service";
import { SongsService } from "@/services/songs-service";
import { songTrack } from "@/utilities/song-track";
import { SongAuthoringToken } from "./song-authoring-token";

/** Each committed seek has a new identity, even when its offset is repeated. */
type SeekCommit = Readonly<{ seconds: number }>;

function useSongEditor(songId?: string) {
    const invalidSongId = songId != null && !SongDocument.validId(songId);
    const [samples, setSamples] = useState<Sample[]>([]);
    const [samplesError, setSamplesError] = useState("");
    const [song, setSong] = useState(() =>
        songId == null ? createSong() : undefined
    );
    const [loadingSong, setLoadingSong] = useState(
        songId != null && !invalidSongId
    );
    const [dirty, setDirty] = useState(false);
    const [imported, setImported] = useState(false);
    const { setToken, token } = useContext(SongAuthoringToken);
    const [message, setMessage] = useState(
        songId == null ? "New draft" : "Ready to edit"
    );
    const [error, setError] = useState(invalidSongId ? "Invalid song ID." : "");
    const [busy, setBusy] = useState(false);
    const [loadingAudio, setLoadingAudio] = useState(false);
    const [preview, setPreview] = useState<null | Player>(null);
    const [seekCommit, setSeekCommit] = useState<SeekCommit>();
    const durationSeconds =
        song == null ? 0 : SongDocument.durationSeconds(song.definition);
    const layers = song?.definition.layers;
    const playing = usePlayerSelector(preview, (state) => state.isPlaying);
    const playbackError = usePlayerSelector(preview, (state) => state.error);
    const player = useRef<Player | undefined>(undefined);
    const playbackRequest = useRef(0);

    useEffect(() => {
        if (layers != null) {
            preview?.setLayerMix(layers);
        }
    }, [layers, preview]);

    useEffect(() => {
        const controller = new AbortController();

        SamplesService.list(controller.signal)
            .then((loadedSamples) => {
                if (!controller.signal.aborted) {
                    setSamples(loadedSamples);
                }
            })
            .catch((failure: unknown) => {
                if (!controller.signal.aborted) {
                    setSamplesError(String(failure));
                }
            });

        return () => {
            controller.abort();
            playbackRequest.current = -1;
            player.current?.stop();
            SampleAudition.stop();
        };
    }, []);

    const stopPreview = useCallback(() => {
        playbackRequest.current++;
        player.current?.stop();
        player.current = undefined;
        setPreview(null);
        setLoadingAudio(false);
    }, []);

    const handleStop = useCallback(() => {
        stopPreview();
        setSeekCommit(undefined);
    }, [stopPreview]);

    const handleEdit = useCallback(
        (edit: SetStateAction<Song>, { mixOnly = false } = {}) => {
            if (!mixOnly) {
                handleStop();
            }

            SampleAudition.stop();

            if (isFunction(edit)) {
                setSong((current) =>
                    current == null ? current : edit(current)
                );
            } else {
                setSong(edit);
            }

            setDirty(true);
            setError("");
        },
        [handleStop]
    );

    function handleImport(document: Song) {
        handleEdit(document);
        setImported(true);
    }

    useEffect(() => {
        if (songId == null || invalidSongId) {
            return;
        }

        const controller = new AbortController();

        SongsService.load(songId, controller.signal)
            .then((loaded) => {
                if (controller.signal.aborted) {
                    return;
                }

                setSong(loaded);
            })
            .catch((failure: unknown) => {
                if (!controller.signal.aborted) {
                    setError(
                        failure instanceof Error
                            ? failure.message
                            : String(failure)
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoadingSong(false);
                }
            });

        return () => controller.abort();
    }, [invalidSongId, songId]);

    async function handleSave() {
        if (song == null) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            const saved = await SongsService.save(song, token);

            setSong(saved);
            setDirty(false);
            setMessage("Saved to the database");

            return saved;
        } catch (failure) {
            setError(String(failure));
        } finally {
            setBusy(false);
        }
    }

    async function handlePlay() {
        if (song == null) {
            return;
        }

        const selectedSeconds = seekCommit?.seconds ?? 0;
        const offsetSeconds =
            player.current == null && selectedSeconds < durationSeconds
                ? selectedSeconds
                : 0;

        stopPreview();

        if (offsetSeconds === 0) {
            setSeekCommit(undefined);
        }

        SampleAudition.stop();
        setError("");

        const request = ++playbackRequest.current;

        setLoadingAudio(true);

        try {
            const { Player } = await import("@/audio/player");

            if (request !== playbackRequest.current) {
                return;
            }

            const preview = new Player();

            player.current = preview;
            await preview.unlockAudio();

            if (request !== playbackRequest.current) {
                preview.stop();

                return;
            }

            const preparation = preview.playOnly(
                songTrack(song, samples, { liveMix: true }),
                offsetSeconds
            );

            setPreview(preview);
            await preparation;

            if (request !== playbackRequest.current) {
                return;
            }

            const snapshot = preview.getSnapshot();

            if (snapshot.error != null) {
                throw snapshot.error;
            }

            preview.resume();
            setSeekCommit(undefined);
        } catch (failure) {
            if (request === playbackRequest.current) {
                handleStop();
                setError(String(failure));
            }
        } finally {
            if (request === playbackRequest.current) {
                setLoadingAudio(false);
            }
        }
    }

    const handleSeek = useCallback(
        (seconds: number) => {
            if (
                loadingAudio ||
                !Number.isFinite(seconds) ||
                durationSeconds <= 0
            ) {
                return;
            }

            const offsetSeconds = clamp(seconds, 0, durationSeconds);
            const { current } = player;
            const track = current?.currentTrack;

            setSeekCommit({ seconds: offsetSeconds });

            // The exact endpoint has no audio to audition. Park there until Play.
            if (
                current?.isPlaying === true &&
                track != null &&
                offsetSeconds < track.durationSeconds
            ) {
                void current.playOnly(track, offsetSeconds);
            } else {
                stopPreview();
            }
        },
        [durationSeconds, loadingAudio, stopPreview]
    );

    const displayError = isEmpty(error)
        ? (playbackError?.message ?? "")
        : error;

    return {
        busy,
        dirty,
        durationSeconds,
        error: loadingSong ? "" : displayError,
        handleEdit,
        handleImport,
        handlePlay,
        handleSave,
        handleSeek,
        handleStop,
        imported,
        loadingAudio,
        loadingSong,
        message,
        player: preview,
        playing,
        samples,
        samplesError,
        seekCommit,
        setToken,
        song,
        token,
    };
}

function createSong(): Song {
    return {
        definition: {
            ambience: [],
            beatsPerBar: 4,
            bpm: 90,
            fadeOutSeconds: 0,
            key: "C",
            layers: [{ events: [], gain: 1, id: "drums", name: "Drums" }],
            lengthBeats: 8,
            mode: "minor",
            schemaVersion: 1,
            sections: [],
        },
        id: crypto.randomUUID().replaceAll("-", "").slice(0, 15),
        title: "Untitled song",
    };
}

export { useSongEditor };
export type { SeekCommit };
