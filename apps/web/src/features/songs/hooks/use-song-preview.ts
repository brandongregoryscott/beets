import type { Sample, Song } from "@beets/common";
import { SongDocument } from "@beets/common";
import { clamp } from "lodash-es";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Player } from "@/audio/player";
import { SampleAudition } from "@/audio/sample-audition";
import { usePlayerSelector } from "@/hooks/use-player-state";
import { songTrack } from "@/utilities/song-track";

/** Each committed seek has a new identity, even when its offset is repeated. */
type SeekCommit = Readonly<{ seconds: number }>;

/** Plays the song being edited, applying volume changes while it plays. */
function useSongPreview(song: Song | undefined, samples: Sample[]) {
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(false);
    const [player, setPlayer] = useState<null | Player>(null);
    const [seekCommit, setSeekCommit] = useState<SeekCommit>();
    const activePlayer = useRef<Player>(undefined);
    const request = useRef<AbortController>(undefined);
    const playing = usePlayerSelector(player, (state) => state.isPlaying);
    const playbackError = usePlayerSelector(player, (state) => state.error);
    const layers = song?.definition.layers;
    const durationSeconds =
        song == null ? 0 : SongDocument.durationSeconds(song.definition);

    useEffect(() => {
        if (layers != null) {
            player?.setLayerMix(layers);
        }
    }, [layers, player]);

    useEffect(
        () => () => {
            request.current?.abort();
            activePlayer.current?.stop();
            SampleAudition.stop();
        },
        []
    );

    /** Ends playback but keeps the selected position. */
    const release = useCallback(() => {
        request.current?.abort();
        activePlayer.current?.stop();
        activePlayer.current = undefined;
        setPlayer(null);
        setLoading(false);
    }, []);

    const handleStop = useCallback(() => {
        release();
        setSeekCommit(undefined);
        setError(undefined);
    }, [release]);

    async function handlePlay() {
        if (song == null) {
            return;
        }

        const selectedSeconds = seekCommit?.seconds ?? 0;
        const offsetSeconds =
            activePlayer.current == null && selectedSeconds < durationSeconds
                ? selectedSeconds
                : 0;

        release();
        SampleAudition.stop();
        setError(undefined);
        setLoading(true);

        if (offsetSeconds === 0) {
            setSeekCommit(undefined);
        }

        const controller = new AbortController();
        const { signal } = controller;

        request.current = controller;

        try {
            const { Player } = await import("@/audio/player");

            signal.throwIfAborted();

            const next = new Player();

            activePlayer.current = next;
            await next.unlockAudio();
            signal.throwIfAborted();

            const preparation = next.playOnly(
                songTrack(song, samples, { liveMix: true }),
                offsetSeconds
            );

            setPlayer(next);
            await preparation;
            signal.throwIfAborted();

            const snapshot = next.getSnapshot();

            if (snapshot.error != null) {
                throw snapshot.error;
            }

            next.resume();
            setSeekCommit(undefined);
            setLoading(false);
        } catch (failure) {
            // Whatever aborted this request already released its player.
            if (!signal.aborted) {
                handleStop();
                setError(String(failure));
            }
        }
    }

    const handleSeek = useCallback(
        (seconds: number) => {
            if (loading || !Number.isFinite(seconds) || durationSeconds <= 0) {
                return;
            }

            const offsetSeconds = clamp(seconds, 0, durationSeconds);
            const { current } = activePlayer;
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
                release();
            }
        },
        [durationSeconds, loading, release]
    );

    return {
        durationSeconds,
        error: error ?? playbackError?.message,
        handlePlay,
        handleSeek,
        handleStop,
        loading,
        player,
        playing,
        seekCommit,
    };
}

export { useSongPreview };
export type { SeekCommit };
