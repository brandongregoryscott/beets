import type { Song } from "@beets/common";
import {
    Box,
    Button,
    chakra,
    Field,
    Flex,
    Input,
    Text,
} from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { isEmpty } from "lodash-es";
import { useEffect, useState } from "react";
import { AdminLayout, AdminTable, ErrorMessage } from "@/components";
import { SongsService } from "@/services/songs-service";
import { Sitemap } from "@/sitemap";

function SongList() {
    const [songs, setSongs] = useState<Song[]>();
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const results = songs?.filter((song) =>
        song.title.toLowerCase().includes(query)
    );

    function handleSearchChange(event: React.ChangeEvent<HTMLInputElement>) {
        setSearch(event.target.value);
    }

    useEffect(() => {
        const controller = new AbortController();

        SongsService.list(controller.signal)
            .then((loaded) => {
                if (!controller.signal.aborted) {
                    setSongs(loaded);
                }
            })
            .catch((failure: unknown) => {
                if (!controller.signal.aborted) {
                    setError(String(failure));
                }
            });

        return () => controller.abort();
    }, []);

    return (
        <AdminLayout
            description="Browse and edit your saved songs."
            title="Songs">
            <Flex alignItems="end" flexWrap="wrap" gap="3">
                <Field.Root flex="1" minWidth="200px">
                    <Field.Label>Search songs</Field.Label>
                    <Input
                        onChange={handleSearchChange}
                        placeholder="Filter by title…"
                        size="sm"
                        type="search"
                        value={search}
                    />
                </Field.Root>
                <Button asChild={true} size="sm">
                    <Link to={Sitemap.NewSong}>New song</Link>
                </Button>
            </Flex>
            {!isEmpty(error) && <ErrorMessage message={error} />}
            {isEmpty(error) && results == null && (
                <Text role="status">Loading songs…</Text>
            )}
            {results?.length === 0 && (
                <Text role="status">
                    {songs?.length === 0
                        ? "No saved songs yet."
                        : "No songs match your search."}
                </Text>
            )}
            {results != null && !isEmpty(results) && (
                <AdminTable label="Saved songs">
                    <thead>
                        <tr>
                            <chakra.th scope="col" width="100%">
                                Song
                            </chakra.th>
                            <th scope="col">BPM</th>
                            <th scope="col">Key</th>
                        </tr>
                    </thead>
                    <tbody>
                        {results.map((song) => (
                            <Box
                                _focusWithin={{ bg: "gray.100" }}
                                _hover={{ bg: "gray.100" }}
                                as="tr"
                                key={song.id}
                                position="relative">
                                <Box as="td" overflowWrap="anywhere">
                                    <Box
                                        _after={{
                                            content: '""',
                                            inset: 0,
                                            position: "absolute",
                                        }}
                                        asChild={true}>
                                        <Link
                                            params={{ songId: song.id }}
                                            to={Sitemap.SongDetail}>
                                            {song.title}
                                        </Link>
                                    </Box>
                                </Box>
                                <td>{song.definition.bpm}</td>
                                <Box as="td" whiteSpace="nowrap">
                                    {song.definition.key} {song.definition.mode}
                                </Box>
                            </Box>
                        ))}
                    </tbody>
                </AdminTable>
            )}
        </AdminLayout>
    );
}

export { SongList };
