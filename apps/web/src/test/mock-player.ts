import { vi } from "vitest";

/** Every Player created through the mock, in creation order. */
const players: MockPlayer[] = [];

class MockPlayer {
    addToPlaylist = vi.fn();

    stop = vi.fn();

    constructor() {
        players.push(this);
    }
}

export { MockPlayer, players };
