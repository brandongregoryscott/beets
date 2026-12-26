import { createFileRoute } from "@tanstack/react-router";
import { SongEditor } from "@/features/songs/components/song-editor";

const Route = createFileRoute("/admin/songs/$songId/")({
    component: SavedSongPage,
});

function SavedSongPage() {
    const { songId } = Route.useParams();

    return <SongEditor key={songId} songId={songId} />;
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
