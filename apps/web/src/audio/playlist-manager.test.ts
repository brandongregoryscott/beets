import { describe, expect, it } from "vitest";
import { PlaylistManager } from "@/audio/playlist-manager";
import { CompiledTrackFactory } from "@/test/factories";

describe("PlaylistManager", () => {
    describe("advance", () => {
        it("returns -1 for empty playlist", () => {
            const manager = new PlaylistManager();

            const result = manager.advance();

            expect(result).toBe(-1);
        });

        it("advances from undefined to index 0", () => {
            const manager = new PlaylistManager();

            manager.addTrack(CompiledTrackFactory.build());

            const result = manager.advance();

            expect(result).toBe(0);
        });

        it("wraps around to the start", () => {
            const manager = new PlaylistManager();

            manager.addTrack(
                CompiledTrackFactory.build({ id: "a", title: "a" })
            );
            manager.addTrack(
                CompiledTrackFactory.build({ id: "b", title: "b" })
            );

            const first = manager.advance();
            const second = manager.advance();
            const third = manager.advance();

            expect(first).toBe(0);
            expect(second).toBe(1);
            expect(third).toBe(0);
        });
    });

    describe("clear", () => {
        it("removes all tracks and resets index", () => {
            const manager = new PlaylistManager();

            manager.addTrack(
                CompiledTrackFactory.build({ id: "test", title: "test" })
            );
            manager.setIndex(0);

            manager.clear();

            expect(manager.getPlaylist()).toHaveLength(0);
            expect(manager.getCurrentIndex()).toBe(-1);
            expect(manager.getCurrentTrack()).toBeUndefined();
        });
    });
});
