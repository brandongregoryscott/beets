import { Box } from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { isEmpty } from "lodash-es";
import { Sitemap } from "@/sitemap";
import { AudioPlayer } from "./components/audio-player/audio-player";
import { useStationSession } from "./hooks/use-station-session";
import { ListenerLayout } from "./listener-layout";

type StationScreenProps = { stationId: string };

function StationScreen(props: StationScreenProps) {
    const { stationId } = props;

    const {
        error,
        isMissing,
        player,
        stationId: resolvedStationId,
        tracks,
    } = useStationSession(stationId);
    const hasEmptyPlaylist = player != null && isEmpty(tracks);

    if (error != null) {
        return (
            <ListenerLayout>
                <Box role="alert">{error}</Box>
            </ListenerLayout>
        );
    }

    if (hasEmptyPlaylist) {
        return (
            <ListenerLayout>
                <Box fontSize="14px" maxWidth="60ch" padding="24px">
                    This station's playlist is empty. Save songs at{" "}
                    <Box as="code">/admin/songs</Box> and{" "}
                    <Link to={Sitemap.Stations}>configure its playlist</Link>.
                </Box>
            </ListenerLayout>
        );
    }

    if (isMissing) {
        return (
            <ListenerLayout>
                <Box padding="24px">
                    Station not found.{" "}
                    <Link to={Sitemap.Stations}>
                        Configure a station playlist
                    </Link>{" "}
                    to start listening.
                </Box>
            </ListenerLayout>
        );
    }

    return (
        <ListenerLayout>
            <AudioPlayer
                player={player}
                stationId={resolvedStationId ?? stationId}
                tracks={tracks}
            />
        </ListenerLayout>
    );
}

export { StationScreen };
