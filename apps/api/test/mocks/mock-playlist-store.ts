import { PlaylistFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import Task from "true-myth/task";
import { vi } from "vitest";
import { PlaylistStore } from "../../src/playlists/playlist-store.js";

class MockPlaylistStore extends PlaylistStore {
    override get = vi
        .fn<PlaylistStore["get"]>()
        .mockImplementation(() => Task.resolve(PlaylistFactory.build()));

    override list = vi
        .fn<PlaylistStore["list"]>()
        .mockImplementation(() => Task.resolve([PlaylistFactory.build()]));

    override upsert = vi
        .fn<PlaylistStore["upsert"]>()
        .mockImplementation((playlist) =>
            Task.resolve({ created: true, playlist })
        );

    constructor() {
        super(new PocketBase());
    }
}

export { MockPlaylistStore };
