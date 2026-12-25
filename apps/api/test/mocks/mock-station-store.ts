import { StationFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { IStationStore } from "../../src/stations/station-store.js";

class MockStationStore implements IStationStore {
    get = vi
        .fn<IStationStore["get"]>()
        .mockImplementation(() => Task.resolve(StationFactory.build()));

    list = vi
        .fn<IStationStore["list"]>()
        .mockImplementation(() => Task.resolve([StationFactory.build()]));

    upsert = vi
        .fn<IStationStore["upsert"]>()
        .mockImplementation((station) =>
            Task.resolve({ created: true, station })
        );
}

export { MockStationStore };
