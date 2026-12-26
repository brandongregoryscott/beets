import type { Station } from "@beets/common";
import type { RecordModel } from "pocketbase";
import type Task from "true-myth/task";
import { StationDocument } from "@beets/common";
import { Inject, Injectable } from "@nestjs/common";
import PocketBase from "pocketbase";
import type { StorageError } from "../storage/storage-request.js";
import { StorageRequest } from "../storage/storage-request.js";

type StationStorageError = StorageError;

type CreateStationResult = { created: boolean; station: Station };

const STATIONS_COLLECTION = "stations";

@Injectable()
class StationStore {
    constructor(@Inject(PocketBase) readonly client: PocketBase) {}

    get(identifier: string): Task<Station, StationStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(STATIONS_COLLECTION)
                .getFirstListItem(
                    this.client.filter(
                        "id = {:identifier} || slug = {:identifier}",
                        { identifier }
                    ),
                    { requestKey: null }
                )
        ).andThen((record) =>
            StorageRequest.decode(() => this.#decode(record))
        );
    }

    list(): Task<Station[], StationStorageError> {
        return StorageRequest.run(() =>
            this.client
                .collection(STATIONS_COLLECTION)
                .getFullList({ requestKey: null, sort: "name" })
        ).andThen((records) =>
            StorageRequest.decode(() =>
                records.map((record) => this.#decode(record))
            )
        );
    }

    upsert(station: Station): Task<CreateStationResult, StationStorageError> {
        return StorageRequest.upsert(
            this.client,
            STATIONS_COLLECTION,
            station.id,
            {
                epochMs: station.epochMs,
                name: station.name,
                playlist: station.playlistId,
                slug: station.slug,
            }
        ).map((created) => ({ created, station }));
    }

    #decode(record: RecordModel): Station {
        return StationDocument.parseStation({
            epochMs: record.epochMs,
            id: record.id,
            name: record.name,
            playlistId: record.playlist,
            slug: record.slug ?? "",
        });
    }
}

export { StationStore };
export type { CreateStationResult, StationStorageError };
