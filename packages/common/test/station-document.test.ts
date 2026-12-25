import { describe, expect, it } from "vitest";
import { StationDocument } from "../src/station-document.js";
import {
    PlaylistFactory,
    SongAmbienceFactory,
    SongFactory,
    StationSnapshotFactory,
} from "../src/testing/index.js";

const silentSong = SongFactory.params({
    definition: { layers: [], lengthBeats: 4 },
    title: "Song",
});

const stationSnapshot = StationSnapshotFactory.params({
    playlist: { name: "Playlist" },
    songs: [silentSong.build()],
    station: { name: "Station", slug: "station" },
});

describe("StationDocument", () => {
    it("accepts ordered saved Songs, including repeated Song IDs", () => {
        const song = silentSong.build();
        const input = stationSnapshot.build({ songs: [song, song] });

        expect(StationDocument.parse(input)).toBe(input);
    });

    it("rejects mismatched playlist ordering and missing sample references", () => {
        const input = stationSnapshot.build();
        const wrongOrder = {
            ...input,
            playlist: PlaylistFactory.build({ songIds: ["song00000000002"] }),
        };

        expect(() => StationDocument.parse(wrongOrder)).toThrow("ordering");

        const missingAudio = stationSnapshot.build({
            songs: [
                silentSong.build({
                    definition: {
                        ambience: [
                            SongAmbienceFactory.build({
                                fadeSeconds: 1,
                                gain: 0.1,
                            }),
                        ],
                    },
                }),
            ],
        });

        expect(() => StationDocument.parse(missingAudio)).toThrow("samples");
    });

    it("rejects malformed timing rather than selecting a song using local time", () => {
        const response = {
            epochMs: 1_700_000_000_000,
            playlistId: "playlist0000001",
            position: {
                endsAtMs: 1000,
                playlistIndex: 0,
                songId: "song00000000001",
                startsAtMs: 2000,
            },
            serverNowMs: 2000,
            stationId: "station00000001",
        };

        expect(() => StationDocument.parsePosition(response)).toThrow();
        expect(
            StationDocument.parsePosition({ ...response, position: null })
                .position
        ).toBeNull();
    });
});
