import { ApiEvents, ApiRoutes, Values } from "@beets/common";
import { config } from "@/config";
import { ApiEvents as ApiEventsService } from "@/utilities/api-events";

class ListenerService {
    /** Keeping this stream open registers one listener; closing it removes them. */
    static subscribe(
        stationId: string,
        onCount: (count: number) => void
    ): () => void {
        return ApiEventsService.subscribe(
            `${config.API_URL}${ApiRoutes.listenerEvents(stationId)}`,
            ApiEvents.Listeners,
            (data) => {
                if (
                    Values.isRecord(data) &&
                    data.station === stationId &&
                    Values.isCount(data.count)
                ) {
                    onCount(data.count);
                }
            }
        );
    }
}

export { ListenerService };
