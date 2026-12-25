import {
    Button,
    Card,
    Field,
    HStack,
    Input,
    Stack,
    Text,
} from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { isEmpty } from "lodash-es";
import { AdminLayout } from "@/components/admin/admin-layout";
import { ErrorMessage } from "@/components/error-message";
import { RichSelect } from "@/components/rich-select";
import { config } from "@/config";
import { Sitemap } from "@/sitemap";
import { PlaylistEditor } from "./components/playlist-editor";
import { useStationEditor } from "./hooks/use-station-editor";

function StationsPage() {
    const editor = useStationEditor();
    const { playlist, setPlaylist: handlePlaylistChange, station } = editor;
    const saved = editor.stations.some((entry) => entry.id === station?.id);

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void editor.handleSave();
    }

    function handleNameChange(event: React.ChangeEvent<HTMLInputElement>) {
        if (station != null) {
            editor.setStation({ ...station, name: event.target.value });
        }
    }

    function handleSlugChange(event: React.ChangeEvent<HTMLInputElement>) {
        if (station != null) {
            editor.setStation({ ...station, slug: event.target.value });
        }
    }

    function handleTokenChange(event: React.ChangeEvent<HTMLInputElement>) {
        editor.setToken(event.target.value);
    }

    return (
        <AdminLayout
            description="Choose saved songs and arrange the playlist everyone hears on a station."
            title="Stations & playlists">
            {!isEmpty(editor.error) && <ErrorMessage message={editor.error} />}
            {!isEmpty(editor.message) && (
                <Text role="status">{editor.message}</Text>
            )}
            {editor.loading ? (
                <Text role="status">Loading stations…</Text>
            ) : (
                <form onSubmit={handleSubmit}>
                    <fieldset
                        disabled={editor.busy}
                        style={{
                            border: 0,
                            margin: 0,
                            minWidth: 0,
                            padding: 0,
                        }}>
                        <Stack gap="6">
                            <Card.Root padding="4">
                                <Stack gap="4">
                                    <Field.Root>
                                        <Field.Label>Saved station</Field.Label>
                                        <RichSelect
                                            ariaLabel="Saved station"
                                            disabled={editor.busy}
                                            items={editor.stations.map(
                                                (entry) => ({
                                                    label: entry.name,
                                                    value: entry.id,
                                                })
                                            )}
                                            onSelect={editor.handleSelect}
                                            placeholder="Choose a station"
                                            value={
                                                saved ? (station?.id ?? "") : ""
                                            }
                                        />
                                    </Field.Root>
                                    <HStack flexWrap="wrap" gap="4">
                                        <Button onClick={editor.handleNew}>
                                            New station
                                        </Button>
                                        <Button
                                            onClick={editor.handleRetry}
                                            variant="plain">
                                            Reload saved data
                                        </Button>
                                    </HStack>
                                    {isEmpty(editor.stations) && (
                                        <Text>
                                            No stations configured yet. Create a
                                            station and add saved songs below.
                                        </Text>
                                    )}
                                </Stack>
                            </Card.Root>
                            {station != null && playlist != null && (
                                <>
                                    <Card.Root padding="4">
                                        <Stack gap="5">
                                            <Field.Root required={true}>
                                                <Field.Label>
                                                    Station name{" "}
                                                    <Field.RequiredIndicator />
                                                </Field.Label>
                                                <Input
                                                    maxLength={200}
                                                    onChange={handleNameChange}
                                                    required={true}
                                                    value={station.name}
                                                />
                                            </Field.Root>
                                            <Field.Root required={true}>
                                                <Field.Label>
                                                    Station slug{" "}
                                                    <Field.RequiredIndicator />
                                                </Field.Label>
                                                <Input
                                                    maxLength={64}
                                                    onChange={handleSlugChange}
                                                    pattern="[a-z0-9][a-z0-9-]*"
                                                    placeholder="boombap"
                                                    required={true}
                                                    value={station.slug}
                                                />
                                                <Field.HelperText>
                                                    Lowercase letters, numbers
                                                    and dashes. Listener URL:
                                                    /station/
                                                    {isEmpty(station.slug)
                                                        ? "your-slug"
                                                        : station.slug}
                                                </Field.HelperText>
                                            </Field.Root>
                                        </Stack>
                                    </Card.Root>
                                    <PlaylistEditor
                                        key={playlist.id}
                                        onChange={handlePlaylistChange}
                                        playlist={playlist}
                                        songs={editor.songs}
                                    />
                                    <Card.Root padding="4">
                                        <Stack gap="5">
                                            {!config.localAuthoring && (
                                                <Field.Root required={true}>
                                                    <Field.Label>
                                                        Authoring token{" "}
                                                        <Field.RequiredIndicator />
                                                    </Field.Label>
                                                    <Input
                                                        autoComplete="off"
                                                        onChange={
                                                            handleTokenChange
                                                        }
                                                        required={true}
                                                        type="password"
                                                        value={editor.token}
                                                    />
                                                    <Field.HelperText>
                                                        Use the same token as
                                                        the song editor. It is
                                                        kept only in memory.
                                                    </Field.HelperText>
                                                </Field.Root>
                                            )}
                                            <Text color="muted" fontSize="sm">
                                                Saving starts a new playlist
                                                rotation. Restart your local API
                                                and reload listeners to activate
                                                the saved changes.
                                            </Text>
                                            <Button
                                                disabled={
                                                    editor.busy ||
                                                    (!config.localAuthoring &&
                                                        isEmpty(
                                                            editor.token.trim()
                                                        ))
                                                }
                                                loading={editor.busy}
                                                loadingText="Saving"
                                                type="submit">
                                                Save station &amp; playlist
                                            </Button>
                                            {saved && (
                                                <Link
                                                    params={{
                                                        stationId: isEmpty(
                                                            station.slug
                                                        )
                                                            ? station.id
                                                            : station.slug,
                                                    }}
                                                    to={Sitemap.Station}>
                                                    Open station →
                                                </Link>
                                            )}
                                        </Stack>
                                    </Card.Root>
                                </>
                            )}
                        </Stack>
                    </fieldset>
                </form>
            )}
        </AdminLayout>
    );
}

export { StationsPage };
