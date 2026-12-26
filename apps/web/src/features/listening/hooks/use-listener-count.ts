import { useEffect, useState } from "react";
import { StationsService } from "@/services/stations-service";

type StationCount = { count: number; stationId: string };

function useListenerCount(stationId: string): number {
    const [current, setCurrent] = useState<StationCount>();

    useEffect(
        () =>
            StationsService.subscribeToListeners(stationId, (count) => {
                setCurrent({ count, stationId });
            }),
        [stationId]
    );

    return current?.stationId === stationId ? current.count : 0;
}

export { useListenerCount };
