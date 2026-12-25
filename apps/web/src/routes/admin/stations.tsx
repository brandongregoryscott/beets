import { createFileRoute } from "@tanstack/react-router";
import { StationsPage } from "@/features/station-authoring/stations-page";

const Route = createFileRoute("/admin/stations")({
    component: StationsPage,
});

// eslint-disable-next-line collation/export-matches-filename
export { Route };
