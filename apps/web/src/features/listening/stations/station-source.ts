import type { StationSnapshot, CompiledTrack } from "@beets/common";
import { StationsService } from "@/services/stations-service";
import { songTrack } from "@/utilities/song-track";

type StationSource = {
    nowMs: () => number;
    resolve: (signal: AbortSignal) => Promise<LivePosition>;
};

type LivePosition = {
    offsetSeconds: number;
    startsAtMs: number;
    trackIndex: number;
};

/** Only extrapolates the server's current slot; never computes playlist rotation. */
class ApiStationSource implements StationSource {
    readonly tracks: CompiledTrack[];

    nowMs = (): number =>
        this.#anchor.serverMs + performance.now() - this.#anchor.monotonicMs;

    resolve = async (signal: AbortSignal): Promise<LivePosition> => {
        // A response can cross a song end in transit. Ask again instead of choosing locally.
        for (let attempt = 0; attempt < 3; attempt++) {
            const sentAt = performance.now();
            const response = await StationsService.position(
                this.snapshot.station.id,
                signal
            );
            const receivedAt = performance.now();

            signal.throwIfAborted();

            if (
                response.stationId !== this.snapshot.station.id ||
                response.playlistId !== this.snapshot.playlist.id ||
                response.epochMs !== this.snapshot.station.epochMs
            ) {
                throw new Error(
                    "Station playlist changed. Reload to join the new broadcast."
                );
            }

            this.#anchor = {
                monotonicMs: receivedAt,
                serverMs: response.serverNowMs + (receivedAt - sentAt) / 2,
            };

            const { position } = response;

            if (position == null) {
                throw new Error("Station is empty or has not started yet");
            }

            const track = this.tracks[position.playlistIndex];

            if (
                track?.id !== position.songId ||
                Math.abs(
                    track.durationSeconds * 1000 -
                        (position.endsAtMs - position.startsAtMs)
                ) > 0.01
            ) {
                throw new Error(
                    "Station playlist changed. Reload to join the new broadcast."
                );
            }

            const nowMs = this.nowMs();

            if (nowMs >= position.endsAtMs) {
                continue;
            }

            return {
                offsetSeconds: Math.max(
                    0,
                    (nowMs - position.startsAtMs) / 1000
                ),
                startsAtMs: position.startsAtMs,
                trackIndex: position.playlistIndex,
            };
        }

        throw new Error(
            "Station timing could not be resolved over this connection. Try again."
        );
    };

    #anchor = { monotonicMs: 0, serverMs: 0 };

    constructor(readonly snapshot: StationSnapshot) {
        this.tracks = snapshot.songs.map((song) =>
            songTrack(song, snapshot.samples)
        );
    }
}

export { ApiStationSource };
export type { LivePosition, StationSource };
