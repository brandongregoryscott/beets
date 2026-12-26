import { StationFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import Task from "true-myth/task";
import { vi } from "vitest";
import { StationStore } from "../../src/stations/station-store.js";

class MockStationStore extends StationStore {
    override get = vi
        .fn<StationStore["get"]>()
        .mockImplementation(() => Task.resolve(StationFactory.build()));

    override list = vi
        .fn<StationStore["list"]>()
        .mockImplementation(() => Task.resolve([StationFactory.build()]));

    override upsert = vi
        .fn<StationStore["upsert"]>()
        .mockImplementation((station) =>
            Task.resolve({ created: true, station })
        );

    constructor() {
        super(new PocketBase());
    }
}

export { MockStationStore };
