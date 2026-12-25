import { ApiEvents, ApiRoutes } from "@beets/common";
import { isNumber } from "lodash-es";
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
                    data != null &&
                    typeof data === "object" &&
                    !Array.isArray(data) &&
                    "station" in data &&
                    data.station === stationId &&
                    "count" in data &&
                    isNumber(data.count) &&
                    Number.isSafeInteger(data.count) &&
                    data.count >= 0
                ) {
                    onCount(data.count);
                }
            }
        );
    }
}

export { ListenerService };
