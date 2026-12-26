import { vi } from "vitest";
import type { ISongStatsStore } from "../../src/song-stats/song-stats-store.js";

class MockSongStatsStore implements ISongStatsStore {
    get = vi.fn<ISongStatsStore["get"]>();

    increment = vi.fn<ISongStatsStore["increment"]>();
}

export { MockSongStatsStore };
