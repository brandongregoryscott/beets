import { createFileRoute } from "@tanstack/react-router";
import { SongList } from "@/features/songs/song-list";

const Route = createFileRoute("/admin/songs/")({ component: SongList });

// eslint-disable-next-line collation/export-matches-filename
export { Route };
