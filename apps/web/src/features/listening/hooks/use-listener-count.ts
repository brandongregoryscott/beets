import { useEffect, useState } from "react";
import { ListenerService } from "../services/listener-service";

type StationCount = { count: number; stationId: string };

function useListenerCount(stationId: string): number {
    const [current, setCurrent] = useState<StationCount>();

    useEffect(
        () =>
            ListenerService.subscribe(stationId, (count) => {
                setCurrent({ count, stationId });
            }),
        [stationId]
    );

    return current?.stationId === stationId ? current.count : 0;
}

export { useListenerCount };
