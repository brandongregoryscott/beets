import type { StationPosition, StationSnapshot } from "@beets/common";
import { SongDocument } from "@beets/common";
import { sum } from "lodash-es";

/** Rotation belongs to the API. Restarting it does not change the stored epoch. */
class StationClock {
    static getPosition(
        snapshot: StationSnapshot,
        nowMs: number
    ): StationPosition {
        const { station } = snapshot;
        const response: StationPosition = {
            epochMs: station.epochMs,
            playlistId: snapshot.playlist.id,
            position: null,
            serverNowMs: nowMs,
            stationId: station.id,
        };
        const durations = snapshot.songs.map(
            (song) => SongDocument.durationSeconds(song.definition) * 1000
        );
        const total = sum(durations);

        if (total <= 0 || nowMs < station.epochMs) {
            return response;
        }

        const rotationMs = (nowMs - station.epochMs) % total;
        const cycleStartMs = nowMs - rotationMs;
        let cursorMs = 0;

        for (let index = 0; index < durations.length; index++) {
            const endMs = cursorMs + durations[index];

            if (rotationMs < endMs) {
                response.position = {
                    endsAtMs: cycleStartMs + endMs,
                    playlistIndex: index,
                    songId: snapshot.songs[index].id,
                    startsAtMs: cycleStartMs + cursorMs,
                };

                return response;
            }

            cursorMs = endMs;
        }

        throw new Error("Cannot resolve station position");
    }
}

export { StationClock };
