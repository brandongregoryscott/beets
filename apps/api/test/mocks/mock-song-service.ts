import { SongFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { ISongService } from "../../src/songs/song-service.js";

class MockSongService implements ISongService {
    get = vi
        .fn<ISongService["get"]>()
        .mockImplementation(() => Task.resolve(SongFactory.build()));

    list = vi
        .fn<ISongService["list"]>()
        .mockImplementation(() => Task.resolve([SongFactory.build()]));

    upsert = vi
        .fn<ISongService["upsert"]>()
        .mockImplementation(() =>
            Task.resolve({ created: true, song: SongFactory.build() })
        );
}

export { MockSongService };
