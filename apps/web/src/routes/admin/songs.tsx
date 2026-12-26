import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { SongAuthoringToken } from "@/features/songs/hooks/song-authoring-token";

const Route = createFileRoute("/admin/songs")({ component: SongsLayout });

function SongsLayout() {
    const [token, setToken] = useState("");
    const authoringToken = useMemo(() => ({ setToken, token }), [token]);

    return (
        <SongAuthoringToken.Provider value={authoringToken}>
            <Outlet />
        </SongAuthoringToken.Provider>
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
