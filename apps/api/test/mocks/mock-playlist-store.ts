import { PlaylistFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { IPlaylistStore } from "../../src/playlists/playlist-store.js";

class MockPlaylistStore implements IPlaylistStore {
    get = vi
        .fn<IPlaylistStore["get"]>()
        .mockImplementation(() => Task.resolve(PlaylistFactory.build()));

    list = vi
        .fn<IPlaylistStore["list"]>()
        .mockImplementation(() => Task.resolve([PlaylistFactory.build()]));

    upsert = vi
        .fn<IPlaylistStore["upsert"]>()
        .mockImplementation((playlist) =>
            Task.resolve({ created: true, playlist })
        );
}

export { MockPlaylistStore };
