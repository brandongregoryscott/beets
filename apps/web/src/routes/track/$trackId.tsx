/* eslint-disable collation/export-matches-filename, collation/consistent-filename-casing */
import { createFileRoute, notFound } from "@tanstack/react-router";
import { DEFAULT_STATION_ID } from "@/constants";
import { AudioPlayer } from "@/features/listening/components/audio-player/audio-player";
import { useStationSession } from "@/features/listening/hooks/use-station-session";
import { ListenerLayout } from "@/features/listening/listener-layout";

const Route = createFileRoute("/track/$trackId")({
    component: TrackPage,
});

function TrackPage() {
    const { trackId } = Route.useParams();
    const { error, isMissing, player, tracks } = useStationSession(
        DEFAULT_STATION_ID,
        trackId
    );

    if (error != null) {
        throw new Error(error);
    }

    if (isMissing) {
        throw notFound();
    }

    return (
        <ListenerLayout>
            <AudioPlayer mode="debug" player={player} tracks={tracks} />
        </ListenerLayout>
    );
}

export { Route };
