import { SongFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { ISongStore } from "../../src/songs/song-store.js";

class MockSongStore implements ISongStore {
    get = vi
        .fn<ISongStore["get"]>()
        .mockImplementation(() => Task.resolve(SongFactory.build()));

    getMany = vi
        .fn<ISongStore["getMany"]>()
        .mockImplementation((ids) =>
            Task.resolve(
                new Map(ids.map((id) => [id, SongFactory.build({ id })]))
            )
        );

    list = vi
        .fn<ISongStore["list"]>()
        .mockImplementation(() => Task.resolve([SongFactory.build()]));

    upsert = vi
        .fn<ISongStore["upsert"]>()
        .mockImplementation((song) => Task.resolve({ created: true, song }));
}

export { MockSongStore };
