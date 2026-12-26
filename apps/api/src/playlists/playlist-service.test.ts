import { PlaylistFactory } from "@beets/common/testing";
import { uniq } from "lodash-es";
import Task from "true-myth/task";
import { describe, expect, it } from "vitest";
import { MockPlaylistStore, MockSongStore } from "../../test/mocks/index.js";
import { PlaylistService } from "./playlist-service.js";

describe("PlaylistService", () => {
    it.each(["not-found", "invalid-record"] as const)(
        "rejects %s Song references before writing a Playlist",
        async (kind) => {
            const store = new MockPlaylistStore();
            const songs = new MockSongStore();

            songs.getMany.mockReturnValue(
                kind === "not-found"
                    ? Task.resolve(new Map())
                    : Task.reject({
                          cause: new Error("invalid Song"),
                          kind,
                          recordId: PlaylistFactory.build().songIds[0],
                      })
            );

            const service = new PlaylistService(store, songs);
            const playlist = PlaylistFactory.build();

            const result = await service.upsert(playlist.id, playlist);

            expect(result.isErr && result.error).toEqual({
                kind: "invalid-playlist",
                message:
                    kind === "not-found"
                        ? `Song ${playlist.songIds[0]} does not exist`
                        : `Song ${playlist.songIds[0]} has an invalid definition`,
            });
            expect(store.upsert).not.toHaveBeenCalled();
        }
    );

    it("validates each Song once and persists the original order with repeats", async () => {
        const store = new MockPlaylistStore();
        const songs = new MockSongStore();
        const service = new PlaylistService(store, songs);
        const playlist = PlaylistFactory.build();

        const result = await service.upsert(playlist.id, playlist);

        expect(result.isOk && result.value.playlist.songIds).toEqual(
            playlist.songIds
        );
        expect(songs.getMany).toHaveBeenCalledExactlyOnceWith(
            uniq(playlist.songIds)
        );
        expect(store.upsert).toHaveBeenCalledExactlyOnceWith(playlist);
    });

    it("rejects malformed input and path mismatches before accessing dependencies", async () => {
        const store = new MockPlaylistStore();
        const songs = new MockSongStore();
        const service = new PlaylistService(store, songs);
        const playlist = PlaylistFactory.build();

        const malformed = await service.upsert(playlist.id, {});
        const mismatch = await service.upsert("playlist0000002", playlist);

        expect(malformed.isErr && malformed.error.kind).toBe(
            "invalid-playlist"
        );
        expect(mismatch.isErr && mismatch.error.kind).toBe("invalid-playlist");
        expect(songs.getMany).not.toHaveBeenCalled();
        expect(store.upsert).not.toHaveBeenCalled();
    });
});
