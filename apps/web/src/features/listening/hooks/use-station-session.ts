import { useEffect, useState } from "react";
import { StationSession } from "../stations/station-session";

function useStationSession(stationId: string, trackId?: string) {
    const key = `${stationId}/${trackId ?? ""}`;
    const [loaded, setLoaded] = useState({
        key: "",
        state: StationSession.empty,
    });

    useEffect(() => {
        const session = new StationSession();

        void session.start(
            stationId,
            (state) => setLoaded({ key, state }),
            trackId
        );

        return () => session.stop();
    }, [key, stationId, trackId]);

    return loaded.key === key ? loaded.state : StationSession.empty;
}

export { useStationSession };
