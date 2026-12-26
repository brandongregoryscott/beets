import PocketBase from "pocketbase";
import { vi } from "vitest";
import { SongStatsStore } from "../../src/song-stats/song-stats-store.js";

class MockSongStatsStore extends SongStatsStore {
    override get = vi.fn<SongStatsStore["get"]>();

    override increment = vi.fn<SongStatsStore["increment"]>();

    constructor() {
        super(new PocketBase());
    }
}

export { MockSongStatsStore };
