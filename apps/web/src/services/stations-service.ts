import type { Station, StationPosition, StationSnapshot } from "@beets/common";
import { ApiEvents, ApiRoutes, StationDocument, Values } from "@beets/common";
import { Request } from "./request";

class StationsService {
    static async list(signal?: AbortSignal): Promise<Station[]> {
        const input = await Request.get({ path: ApiRoutes.Stations, signal });

        if (!Array.isArray(input)) {
            throw new Error("Invalid stations response");
        }

        return input.map((station) => StationDocument.parseStation(station));
    }

    static async load(
        id: string,
        signal?: AbortSignal
    ): Promise<StationSnapshot> {
        return StationDocument.parse(
            await Request.get({ path: ApiRoutes.station(id), signal })
        );
    }

    static async position(
        id: string,
        signal?: AbortSignal
    ): Promise<StationPosition> {
        return StationDocument.parsePosition(
            await Request.get({
                path: ApiRoutes.stationPosition(id),
                signal,
            })
        );
    }

    static async save(station: Station, token: string): Promise<Station> {
        StationDocument.parseStation(station);

        return StationDocument.parseStation(
            await Request.put({
                body: station,
                path: ApiRoutes.saveStation(station.id),
                token,
            })
        );
    }

    /** Keeping this stream open registers one listener; closing it removes them. */
    static subscribeToListeners(
        stationId: string,
        onCount: (count: number) => void
    ): () => void {
        return Request.subscribe({
            event: ApiEvents.Listeners,
            onData: (data) => {
                if (
                    Values.isRecord(data) &&
                    data.station === stationId &&
                    Values.isCount(data.count)
                ) {
                    onCount(data.count);
                }
            },
            path: ApiRoutes.listenerEvents(stationId),
        });
    }
}

export { StationsService };
