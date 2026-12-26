import { SongFactory, StationSnapshotFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { StationClock } from "./station-clock.js";

describe("StationClock", () => {
    it.each([
        [0, 0, 0, 4000],
        [2500, 0, 0, 4000],
        [4000, 1, 4000, 10000],
        [9999, 1, 4000, 10000],
        [10000, 2, 10000, 14000],
        [14000, 0, 14000, 18000],
        [18000, 1, 18000, 24000],
    ])(
        "resolves elapsed %i ms to playlist slot %i",
        (elapsed, index, starts, ends) => {
            const first = SongFactory.build({
                definition: { bpm: 60, layers: [], lengthBeats: 4 },
            });
            const second = SongFactory.build({
                definition: { bpm: 60, layers: [], lengthBeats: 6 },
                id: "song00000000002",
            });
            const snapshot = StationSnapshotFactory.build({
                playlist: { songIds: [first.id, second.id, first.id] },
                songs: [first, second],
            });
            const { epochMs } = snapshot.station;
            const result = StationClock.getPosition(
                snapshot,
                epochMs + elapsed
            );

            expect(result.position).toEqual({
                endsAtMs: epochMs + ends,
                playlistIndex: index,
                songId: snapshot.playlist.songIds[index],
                startsAtMs: epochMs + starts,
            });
            expect(result.serverNowMs).toBe(epochMs + elapsed);
        }
    );

    it("has no current song for empty playlists or epochs in the future", () => {
        const snapshot = StationSnapshotFactory.build();

        expect(
            StationClock.getPosition(snapshot, snapshot.station.epochMs - 1)
                .position
        ).toBeNull();
        snapshot.songs = [];
        snapshot.playlist.songIds = [];
        expect(
            StationClock.getPosition(snapshot, snapshot.station.epochMs)
                .position
        ).toBeNull();
    });

    it("keeps fractional song durations and resumes the same position after a restart", () => {
        const snapshot = StationSnapshotFactory.build();

        snapshot.songs[0].definition.bpm = 91;

        const start = snapshot.station.epochMs;
        const duration = ((8 * 60) / 91) * 1000;

        expect(
            StationClock.getPosition(snapshot, start).position?.endsAtMs
        ).toBeCloseTo(start + duration, 3);

        const now = start + 1234567;
        const persisted = JSON.parse(JSON.stringify(snapshot));

        expect(StationClock.getPosition(persisted, now)).toEqual(
            StationClock.getPosition(snapshot, now)
        );
    });
});
