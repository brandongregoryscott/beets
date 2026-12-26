import { describe, expect, it } from "vitest";
import { StationDocument } from "../src/station-document.js";
import {
    PlaylistFactory,
    SongFactory,
    StationSnapshotFactory,
} from "../src/testing/index.js";

describe("StationSnapshotFactory", () => {
    it("builds a valid station snapshot by default", () => {
        const snapshot = StationSnapshotFactory.build();

        expect(StationDocument.parse(snapshot)).toBe(snapshot);
    });

    it("builds coherent snapshots from supplied Songs and Playlist, preserving repeats", () => {
        const first = SongFactory.build();
        const second = SongFactory.build({ id: "song00000000002" });
        const playlist = PlaylistFactory.build({
            id: "playlist0000002",
            songIds: [second.id, first.id, second.id],
        });

        const snapshot = StationSnapshotFactory.build(
            {},
            { associations: { playlist, songs: [first, second] } }
        );

        expect(snapshot.station.playlistId).toBe(playlist.id);
        expect(snapshot.songs).toEqual([second, first, second]);

        snapshot.songs[0].definition.layers[0].events[0].velocity = 0;

        expect(second.definition.layers[0].events[0].velocity).toBe(0.8);
    });
});
