import { createFileRoute } from "@tanstack/react-router";
import { SongEditor } from "@/features/songs/components/song-editor";

const Route = createFileRoute("/admin/songs/new/")({
    component: NewSongPage,
});

function NewSongPage() {
    return <SongEditor />;
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
