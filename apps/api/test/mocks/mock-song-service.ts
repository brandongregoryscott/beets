import { SongFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import { SongService } from "../../src/songs/song-service.js";
import { MockSampleStore } from "./mock-sample-store.js";
import { MockSongStore } from "./mock-song-store.js";

class MockSongService extends SongService {
    override get = vi
        .fn<SongService["get"]>()
        .mockImplementation(() => Task.resolve(SongFactory.build()));

    override list = vi
        .fn<SongService["list"]>()
        .mockImplementation(() => Task.resolve([SongFactory.build()]));

    override upsert = vi
        .fn<SongService["upsert"]>()
        .mockImplementation(() =>
            Task.resolve({ created: true, song: SongFactory.build() })
        );

    constructor() {
        super(new MockSongStore(), new MockSampleStore());
    }
}

export { MockSongService };
