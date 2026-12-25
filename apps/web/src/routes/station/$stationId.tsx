/* eslint-disable collation/export-matches-filename, collation/consistent-filename-casing */
import { createFileRoute } from "@tanstack/react-router";
import { StationScreen } from "@/features/listening/station-screen";

const Route = createFileRoute("/station/$stationId")({
    component: StationPage,
});

function StationPage() {
    const { stationId } = Route.useParams();

    return <StationScreen stationId={stationId} />;
}

export { Route };
