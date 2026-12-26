import type { CompiledTrack } from "@beets/common";
import { isApiError } from "@beets/common";
import type { Player } from "@/audio/player";
import { SamplesService } from "@/services/samples-service";
import { SongMissingError, SongsService } from "@/services/songs-service";
import {
    StationMissingError,
    StationsService,
} from "@/services/stations-service";
import { songTrack } from "@/utilities/song-track";
import { ApiStationSource } from "./station-source";

type SessionState = {
    error?: string;
    isMissing: boolean;
    player: null | Player;
    stationId?: string;
    tracks: CompiledTrack[];
};

class StationSession {
    static empty: SessionState = {
        isMissing: false,
        player: null,
        tracks: [],
    };

    #controller = new AbortController();

    #player: Player | undefined;

    #unsubscribe: (() => void) | undefined;

    async start(
        stationId: string,
        publish: (state: SessionState) => void,
        trackId?: string
    ): Promise<void> {
        const { signal } = this.#controller;

        try {
            let tracks: CompiledTrack[];
            let source: ApiStationSource | undefined;

            if (trackId == null) {
                const snapshot = await StationsService.load(stationId, signal);

                source = new ApiStationSource(snapshot);
                ({ tracks } = source);
            } else {
                const [song, samples] = await Promise.all([
                    SongsService.load(trackId, signal),
                    SamplesService.list(signal),
                ]);

                tracks = [songTrack(song, samples)];
            }

            signal.throwIfAborted();

            const { Player } = await import("@/audio/player");

            signal.throwIfAborted();

            const player = new Player(source);

            this.#player = player;

            tracks.forEach((track) => player.addToPlaylist(track));

            const state: SessionState = {
                isMissing: false,
                player,
                stationId: source?.snapshot.station.id,
                tracks,
            };

            let reported: Error | undefined;

            this.#unsubscribe = player.subscribe(() => {
                const { error } = player.getSnapshot();

                if (signal.aborted || error == null || error === reported) {
                    return;
                }

                reported = error;
                publish({ ...state, error: error.message });
            });

            if (!signal.aborted) {
                publish(state);
            }
        } catch (error) {
            if (!signal.aborted) {
                this.#player?.stop();
                publish(
                    error instanceof StationMissingError ||
                        error instanceof SongMissingError ||
                        (isApiError(error) && error.name === "ERROR_NOT_FOUND")
                        ? { ...StationSession.empty, isMissing: true }
                        : { ...StationSession.empty, error: String(error) }
                );
            }
        }
    }

    stop(): void {
        this.#controller.abort();
        this.#unsubscribe?.();
        this.#unsubscribe = undefined;
        this.#player?.stop();
        this.#player = undefined;
    }
}

export { StationSession };
