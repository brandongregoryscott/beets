import { SongFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import Task from "true-myth/task";
import { vi } from "vitest";
import { SongStore } from "../../src/songs/song-store.js";

class MockSongStore extends SongStore {
    override get = vi
        .fn<SongStore["get"]>()
        .mockImplementation(() => Task.resolve(SongFactory.build()));

    override getMany = vi
        .fn<SongStore["getMany"]>()
        .mockImplementation((ids) =>
            Task.resolve(
                new Map(ids.map((id) => [id, SongFactory.build({ id })]))
            )
        );

    override list = vi
        .fn<SongStore["list"]>()
        .mockImplementation(() => Task.resolve([SongFactory.build()]));

    override upsert = vi
        .fn<SongStore["upsert"]>()
        .mockImplementation((song) => Task.resolve({ created: true, song }));

    constructor() {
        super(new PocketBase());
    }
}

export { MockSongStore };
