import type { Sample, Song } from "@beets/common";
import type { SetStateAction } from "react";
import { SongDocument } from "@beets/common";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isFunction } from "lodash-es";
import { useCallback, useContext, useState } from "react";
import { SampleAudition } from "@/audio/sample-audition";
import { ApiQueries } from "@/services/api-queries";
import { SongsService } from "@/services/songs-service";
import { SongAuthoringToken } from "./song-authoring-token";
import { useSongPreview } from "./use-song-preview";

type SaveOptions = { onSuccess: (saved: Song) => void };

/** A stable value, so that memoized layers do not rerender while loading. */
const NO_SAMPLES: Sample[] = [];

/** Owns the draft of one song. Without an ID, it starts a new song. */
function useSongEditor(songId?: string) {
    const queryClient = useQueryClient();
    const { setToken, token } = useContext(SongAuthoringToken);
    const invalidSongId = songId != null && !SongDocument.validId(songId);
    const [draft, setDraft] = useState(() =>
        songId == null ? createSong() : undefined
    );
    const [dirty, setDirty] = useState(false);
    const [imported, setImported] = useState(false);
    const samples = useQuery(ApiQueries.samples);
    const loaded = useQuery({
        ...ApiQueries.song(songId ?? ""),
        enabled: songId != null && !invalidSongId,
    });
    const song = draft ?? loaded.data;
    const preview = useSongPreview(song, samples.data ?? NO_SAMPLES);
    const { handleStop } = preview;

    const save = useMutation({
        mutationFn: (edited: Song) => SongsService.save(edited, token),
        networkMode: "always",
        onSuccess: (saved) => {
            setDraft(saved);
            setDirty(false);
            void queryClient.invalidateQueries({
                exact: true,
                queryKey: ApiQueries.songs.queryKey,
            });
        },
    });
    const { reset: resetSave } = save;

    const handleEdit = useCallback(
        (edit: SetStateAction<Song>, { mixOnly = false } = {}) => {
            if (!mixOnly) {
                handleStop();
            }

            SampleAudition.stop();
            resetSave();
            setDirty(true);

            setDraft((current) => {
                const previous = current ?? loaded.data;

                if (!isFunction(edit)) {
                    return edit;
                }

                return previous == null ? previous : edit(previous);
            });
        },
        [handleStop, loaded.data, resetSave]
    );

    function handleImport(document: Song) {
        handleEdit(document);
        setImported(true);
    }

    function handleSave(options: SaveOptions) {
        if (song != null) {
            save.mutate(song, options);
        }
    }

    const initialMessage = songId == null ? "New draft" : "Ready to edit";

    return {
        busy: save.isPending,
        dirty,
        error: invalidSongId
            ? "Invalid song ID."
            : (loaded.error?.message ?? save.error?.message ?? preview.error),
        handleEdit,
        handleImport,
        handleSave,
        imported,
        loadingSong: loaded.isLoading,
        message: save.isSuccess ? "Saved to the database" : initialMessage,
        preview,
        samples: samples.data ?? NO_SAMPLES,
        samplesError: samples.error?.message,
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
