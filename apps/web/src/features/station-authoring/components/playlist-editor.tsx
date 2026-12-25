import type { Playlist, Song } from "@beets/common";
import {
    Box,
    Button,
    Card,
    Field,
    Heading,
    HStack,
    Input,
    Stack,
    Text,
} from "@chakra-ui/react";
import { isEmpty } from "lodash-es";
import { useState } from "react";
import { RichSelect } from "@/components/rich-select";

type PlaylistEditorProps = {
    onChange: (playlist: Playlist) => void;
    playlist: Playlist;
    songs: Song[];
};

function PlaylistEditor(props: PlaylistEditorProps) {
    const { onChange, playlist, songs } = props;

    const [selectedSong, setSelectedSong] = useState("");
    const byId = new Map(songs.map((song) => [song.id, song]));

    function handleMove(index: number, offset: number) {
        const songIds = [...playlist.songIds];
        const target = index + offset;

        if (target < 0 || target >= songIds.length) {
            return;
        }

        [songIds[index], songIds[target]] = [songIds[target], songIds[index]];
        onChange({ ...playlist, songIds });
    }

    function handleAdd() {
        if (byId.has(selectedSong)) {
            onChange({
                ...playlist,
                songIds: [...playlist.songIds, selectedSong],
            });
        }
    }

    function handleNameChange(event: React.ChangeEvent<HTMLInputElement>) {
        onChange({ ...playlist, name: event.target.value });
    }

    return (
        <Card.Root padding="4">
            <Stack gap="5">
                <Heading as="h2" size="lg">
                    Playlist
                </Heading>
                <Field.Root required={true}>
                    <Field.Label>
                        Playlist name <Field.RequiredIndicator />
                    </Field.Label>
                    <Input
                        maxLength={200}
                        onChange={handleNameChange}
                        value={playlist.name}
                    />
                </Field.Root>
                <Text color="muted" fontSize="sm">
                    Songs play in this order and repeat when the playlist ends.
                    Add the same song more than once to repeat it.
                </Text>
                {isEmpty(playlist.songIds) ? (
                    <Text>
                        No songs added yet. An empty playlist will not play.
                    </Text>
                ) : (
                    <Stack
                        aria-label="Playlist songs"
                        as="ol"
                        gap="4"
                        listStyleType="none"
                        margin="0">
                        {playlist.songIds.map((id, index) => {
                            function handleMoveUp() {
                                handleMove(index, -1);
                            }

                            function handleMoveDown() {
                                handleMove(index, 1);
                            }

                            function handleRemoveSong() {
                                onChange({
                                    ...playlist,
                                    songIds: playlist.songIds.filter(
                                        (_entry, position) => position !== index
                                    ),
                                });
                            }

                            return (
                                <Box
                                    as="li"
                                    borderBottom="1px solid"
                                    borderColor="gray.200"
                                    key={`${id}-${index}`}
                                    paddingBottom="4">
                                    <Stack gap="3">
                                        <Text overflowWrap="anywhere">
                                            {index + 1}.{" "}
                                            {byId.get(id)?.title ??
                                                `Missing song (${id})`}
                                        </Text>
                                        <HStack flexWrap="wrap" gap="3">
                                            <Button
                                                aria-label={`Move song ${index + 1} up`}
                                                disabled={index === 0}
                                                onClick={handleMoveUp}
                                                size="sm">
                                                Move up
                                            </Button>
                                            <Button
                                                aria-label={`Move song ${index + 1} down`}
                                                disabled={
                                                    index ===
                                                    playlist.songIds.length - 1
                                                }
                                                onClick={handleMoveDown}
                                                size="sm">
                                                Move down
                                            </Button>
                                            <Button
                                                aria-label={`Remove song ${index + 1}`}
                                                onClick={handleRemoveSong}
                                                size="sm">
                                                Remove
                                            </Button>
                                        </HStack>
                                    </Stack>
                                </Box>
                            );
                        })}
                    </Stack>
                )}
                <Field.Root>
                    <Field.Label>Add saved song</Field.Label>
                    <RichSelect
                        ariaLabel="Add saved song"
                        items={songs.map((song) => ({
                            label: song.title,
                            value: song.id,
                        }))}
                        onSelect={setSelectedSong}
                        placeholder="Choose a song"
                        value={selectedSong}
                    />
                </Field.Root>
                <Button
                    alignSelf="start"
                    disabled={!byId.has(selectedSong)}
                    onClick={handleAdd}>
                    Add song
                </Button>
                {isEmpty(songs) && (
                    <Text>
                        Save a song in the song editor first, then reload this
                        page.
                    </Text>
                )}
            </Stack>
        </Card.Root>
    );
}

export { PlaylistEditor };
