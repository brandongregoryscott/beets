import type { ChangeEvent } from "react";
import { SongDocument } from "@beets/common";
import {
    Button,
    Card,
    chakra,
    Field,
    Flex,
    Input,
    Stack,
    Text,
} from "@chakra-ui/react";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { isEmpty } from "lodash-es";
import { AdminLayout, ErrorMessage, toaster } from "@/components";
import { config } from "@/config";
import { Sitemap } from "@/sitemap";
import { useSongEditor } from "../hooks/use-song-editor";
import { SongImportDialog } from "./song-import-dialog";
import { SongSeekControl } from "./song-seek-control";
import { SongSequencer } from "./song-sequencer";

type SongEditorProps = { songId?: string };

function SongEditor(props: SongEditorProps) {
    const { songId } = props;
    const navigate = useNavigate();
    const editor = useSongEditor(songId);
    const { song } = editor;
    const isDraft = songId == null;
    const status = editor.dirty ? "Unsaved changes" : editor.message;

    function handleUpdateTitle(title: string) {
        editor.handleEdit((current) => ({ ...current, title }));
    }

    function handleTitleChange(event: ChangeEvent<HTMLInputElement>) {
        handleUpdateTitle(event.target.value);
    }

    function handleRegenerateTitle() {
        if (song != null) {
            handleUpdateTitle(
                SongDocument.generateTitle(Math.random, song.title)
            );
        }
    }

    useBlocker({
        enableBeforeUnload: editor.dirty || editor.busy,
        shouldBlockFn: (locations) => {
            const { current, next } = locations;

            return (
                current.pathname !== next.pathname &&
                (editor.busy ||
                    (editor.dirty &&
                        !window.confirm(
                            "Leave this editor and discard your unsaved changes?"
                        )))
            );
        },
    });

    async function handleExportSong() {
        if (song == null) {
            return;
        }

        try {
            await navigator.clipboard.writeText(JSON.stringify(song, null, 2));
            toaster.update("song-json-export", {
                title: "Song JSON copied to the clipboard.",
                type: "success",
            });
        } catch {
            toaster.update("song-json-export", {
                title: "Could not copy song JSON to the clipboard.",
                type: "error",
            });
        }
    }

    async function handleSaveSong() {
        const saved = await editor.handleSave();

        if (!(saved != null && isDraft)) {
            return;
        }

        toaster.update("song-save", {
            title: "Song saved.",
            type: "success",
        });
        await navigate({
            ignoreBlocker: true,
            params: { songId: saved.id },
            replace: true,
            to: Sitemap.SongDetail,
        });
    }

    function handlePlay() {
        void editor.handlePlay();
    }

    function handleTokenChange(event: ChangeEvent<HTMLInputElement>) {
        editor.setToken(event.target.value);
    }

    return (
        <AdminLayout
            actions={
                song != null && (
                    <Flex flexWrap="wrap" gap="3">
                        {isDraft && (
                            <SongImportDialog
                                dirty={editor.dirty}
                                onImport={editor.handleImport}
                            />
                        )}
                        <Button
                            onClick={handleExportSong}
                            size="sm"
                            variant="outline">
                            Export JSON
                        </Button>
                    </Flex>
                )
            }
            backLink={<Link to={Sitemap.Songs}>← Back to songs</Link>}
            description="Arrange samples, adjust the mix and preview your song."
            title={isDraft ? "New song" : "Edit song"}>
            {editor.loadingSong && <Text role="status">Loading song…</Text>}
            {!isEmpty(editor.error) && <ErrorMessage message={editor.error} />}
            {!isEmpty(editor.samplesError) && (
                <ErrorMessage message={editor.samplesError} />
            )}
            <chakra.fieldset
                border="0"
                disabled={editor.busy}
                margin="0"
                minWidth="0"
                padding="0">
                <Stack gap="5">
                    {song != null && (
                        <>
                            <Card.Root
                                aria-label="Song transport"
                                as="section"
                                padding="4">
                                <Stack gap="3">
                                    <Flex
                                        alignItems="center"
                                        flexWrap="wrap"
                                        gap="4">
                                        <Stack
                                            flex="1"
                                            gap="2"
                                            minWidth="220px">
                                            <Field.Root>
                                                <Field.Label>
                                                    Song title
                                                </Field.Label>
                                                <Flex gap="2" width="full">
                                                    <Input
                                                        aria-label="Song title"
                                                        onChange={
                                                            handleTitleChange
                                                        }
                                                        size="sm"
                                                        value={song.title}
                                                    />
                                                    <Button
                                                        aria-label="Regenerate song title"
                                                        onClick={
                                                            handleRegenerateTitle
                                                        }
                                                        size="sm"
                                                        variant="outline">
                                                        Regenerate
                                                    </Button>
                                                </Flex>
                                            </Field.Root>
                                            <Text color="muted" fontSize="xs">
                                                {song.definition.bpm} BPM · 4/4
                                                ·{" "}
                                                {Math.ceil(
                                                    song.definition
                                                        .lengthBeats / 4
                                                )}{" "}
                                                bars · {song.definition.key}{" "}
                                                {song.definition.mode}
                                            </Text>
                                        </Stack>
                                        <Flex flexWrap="wrap" gap="3">
                                            <Button
                                                aria-pressed={editor.playing}
                                                loading={editor.loadingAudio}
                                                onClick={handlePlay}
                                                size="sm">
                                                Play
                                            </Button>
                                            <Button
                                                disabled={
                                                    !editor.playing &&
                                                    !editor.loadingAudio &&
                                                    editor.seekCommit == null
                                                }
                                                onClick={editor.handleStop}
                                                size="sm">
                                                Stop
                                            </Button>
                                            <Button
                                                disabled={
                                                    !config.localAuthoring &&
                                                    isEmpty(editor.token.trim())
                                                }
                                                onClick={handleSaveSong}
                                                size="sm"
                                                variant="solid">
                                                Save song
                                            </Button>
                                        </Flex>
                                    </Flex>
                                    <SongSeekControl
                                        disabled={editor.loadingAudio}
                                        durationSeconds={editor.durationSeconds}
                                        onSeek={editor.handleSeek}
                                        player={editor.player}
                                        selectedSeconds={
                                            editor.seekCommit?.seconds ?? 0
                                        }
                                    />
                                    <Text color="muted" fontSize="xs">
                                        Seek to choose where to listen. Adjust
                                        volumes during playback.
                                    </Text>
                                    <Text
                                        color="muted"
                                        fontSize="xs"
                                        role="status">
                                        {editor.busy ? "Working…" : status}
                                    </Text>
                                    {editor.imported && (
                                        <Text color="muted" fontSize="xs">
                                            Saving uses the imported ID and
                                            replaces any saved song with that
                                            ID.
                                        </Text>
                                    )}
                                </Stack>
                            </Card.Root>
                            <SongSequencer
                                key={song.id}
                                onChange={editor.handleEdit}
                                onSeek={editor.handleSeek}
                                onStopSong={editor.handleStop}
                                player={editor.player}
                                samples={editor.samples}
                                seekCommit={editor.seekCommit}
                                seekDisabled={editor.loadingAudio}
                                song={song}
                            />
                            {!config.localAuthoring && (
                                <Card.Root padding="4">
                                    <chakra.details open={true}>
                                        <chakra.summary
                                            cursor="pointer"
                                            fontWeight="semibold">
                                            Local / admin save access
                                        </chakra.summary>
                                        <Field.Root
                                            marginTop="4"
                                            maxWidth="360px">
                                            <Field.Label>
                                                Authoring token
                                            </Field.Label>
                                            <Input
                                                aria-label="Authoring token"
                                                autoComplete="off"
                                                onChange={handleTokenChange}
                                                size="sm"
                                                type="password"
                                                value={editor.token}
                                            />
                                            <Field.HelperText>
                                                Enter your local authoring token
                                                to enable Save song. It stays in
                                                memory for this session.
                                            </Field.HelperText>
                                        </Field.Root>
                                    </chakra.details>
                                </Card.Root>
                            )}
                        </>
                    )}
                </Stack>
            </chakra.fieldset>
        </AdminLayout>
    );
}

export { SongEditor };
