import type { Station, StationPosition, StationSnapshot } from "@beets/common";
import { ApiRoutes, StationDocument } from "@beets/common";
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
}

class StationMissingError extends Error {}

export { StationMissingError, StationsService };
