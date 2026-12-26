import type { CompiledTrack, SongLayerMix } from "@beets/common";
import { isEmpty } from "lodash-es";
import * as Tone from "tone";
import type {
    LivePosition,
    StationSource,
} from "@/features/listening/stations/station-source";
import { AudioEngine } from "@/audio/audio-engine";
import { MediaSessionBridge } from "@/audio/media-session-bridge";
import { PlaylistManager } from "@/audio/playlist-manager";

type PlayerState = Readonly<{
    error?: Error;
    isPlaying: boolean;
    nowMs: number;
    positionSeconds: number;
    track?: CompiledTrack;
}>;

/** Coordinates the audio engine, playlist and media session. */
class Player {
    /** Live station and preview playback exclusively share the application transport. */
    static #active: Player | undefined;

    getSnapshot = (): PlayerState => this.#state;

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);

        return () => {
            this.#listeners.delete(listener);
        };
    };

    #audioEngine: AudioEngine;

    #controller = new AbortController();

    #disposed = false;

    #listeners = new Set<() => void>();

    #mediaSession: MediaSessionBridge;

    #playlist: PlaylistManager;

    #preparation: Promise<void> = Promise.resolve();

    #previewMix: readonly SongLayerMix[] | undefined;

    #state: PlayerState = {
        isPlaying: false,
        nowMs: Date.now(),
        positionSeconds: 0,
    };

    #stationPlayback = false;

    #toggleVersion = 0;

    #trackVersion = 0;

    constructor(readonly stationSource?: StationSource) {
        this.#audioEngine = new AudioEngine();
        this.#mediaSession = new MediaSessionBridge();
        this.#playlist = new PlaylistManager();

        // Sync mute state, or a track loaded before the first play would start
        // at full gain.
        this.#audioEngine.setMuted(true);
    }

    get currentTrack(): CompiledTrack | undefined {
        return this.#state.track;
    }

    get isPlaying(): boolean {
        return this.#state.isPlaying;
    }

    addToPlaylist(track: CompiledTrack): void {
        this.#playlist.addTrack(track);
    }

    /**
     * Prepares the selected track at an offset without changing mute. Failures
     * are published in the snapshot.
     */
    initAtTrackTime(trackIndex: number, seconds: number): Promise<void> {
        if (this.#disposed || isEmpty(this.#playlist.getPlaylist())) {
            return Promise.resolve();
        }

        if (this.#playlist.getCurrentIndex() === trackIndex) {
            return this.#preparation;
        }

        this.#stationPlayback = false;

        return this.#playTrack(trackIndex, seconds);
    }

    /** Mutes audio output. The transport keeps running so it stays in sync. */
    pause(): void {
        this.#toggleVersion++;
        this.#setPlaying(false);
    }

    /**
     * Replaces the queue with one track and starts it at the offset, even if
     * the same slot is already playing. Failures are published in the snapshot.
     */
    playOnly(track: CompiledTrack, offsetSeconds = 0): Promise<void> {
        if (this.#disposed) {
            return Promise.resolve();
        }

        this.#stationPlayback = false;

        // A seek reloads the current preview with its latest mix.
        if (track !== this.currentTrack) {
            this.#previewMix = track.layerMix;
        }

        this.#playlist.clear();
        this.#playlist.addTrack(track);

        return this.#playTrack(0, offsetSeconds);
    }

    /** Unmutes audio output, resuming from the current transport position. */
    resume(): void {
        this.#toggleVersion++;
        this.#setPlaying(true);
    }

    setLayerMix(layers: readonly SongLayerMix[]): void {
        if (this.#previewMix == null || this.#disposed) {
            return;
        }

        this.#previewMix = layers;
        this.#audioEngine.setLayerMix(layers);
    }

    /**
     * Starts the Station playlist at its current wall-clock position. Failures
     * are published in the snapshot.
     */
    startStation(): Promise<void> {
        if (this.#disposed || isEmpty(this.#playlist.getPlaylist())) {
            return Promise.resolve();
        }

        if (this.#stationPlayback && this.#state.error == null) {
            return this.#preparation;
        }

        if (this.stationSource == null) {
            return Promise.reject(
                new Error("Station playback requires API timing")
            );
        }

        this.#stationPlayback = true;

        return this.#playLive();
    }

    /** Stops playback and disposes this player's engine and media session. */
    stop(): void {
        if (this.#disposed) {
            return;
        }

        this.#disposed = true;
        this.#controller.abort();
        this.#trackVersion++;
        this.pause();
        this.#audioEngine.stop();

        if (Player.#active === this) {
            Player.#active = undefined;
            this.#mediaSession.clear();
        }

        this.#listeners.clear();
    }

    /** User-gesture toggle shared by browser controls and Media Session actions. */
    async toggle(): Promise<void> {
        if (this.#disposed) {
            return;
        }

        if (this.isPlaying) {
            this.pause();

            return;
        }

        const version = ++this.#toggleVersion;

        try {
            await this.unlockAudio();

            if (!this.#disposed && version === this.#toggleVersion) {
                if (this.#stationPlayback) {
                    await this.#playLive();
                } else if (this.#state.error != null) {
                    // Unmuting alone would present a failed load as playing.
                    await this.#playTrack(
                        this.#playlist.getCurrentIndex(),
                        this.#state.positionSeconds
                    );
                }
            }

            if (!this.#disposed && version === this.#toggleVersion) {
                this.resume();
            }
        } catch (error) {
            if (!this.#disposed && version === this.#toggleVersion) {
                this.#fail(error);
            }
        }
    }

    /** Must be called from a user gesture before audio can play. */
    async unlockAudio(): Promise<void> {
        await Tone.start();
    }

    #fail(error: unknown): void {
        this.#toggleVersion++;
        this.#audioEngine.setMuted(true);
        this.#publish({
            error: error instanceof Error ? error : new Error(String(error)),
            isPlaying: false,
        });
    }

    #playLive(): Promise<void> {
        const version = ++this.#trackVersion;

        this.#preparation = (async () => {
            try {
                const live = await this.stationSource?.resolve(
                    this.#controller.signal
                );

                if (version === this.#trackVersion && live != null) {
                    await this.#playTrack(
                        live.trackIndex,
                        live.offsetSeconds,
                        live
                    );
                }
            } catch (error) {
                if (version === this.#trackVersion) {
                    this.#fail(error);
                }
            }
        })();

        return this.#preparation;
    }

    #playNext(): void {
        if (isEmpty(this.#playlist.getPlaylist())) {
            return;
        }

        if (this.#stationPlayback) {
            void this.#playLive();

            return;
        }

        const nextIndex = this.#playlist.advance();

        if (nextIndex >= 0) {
            void this.#playTrack(nextIndex);
        }
    }

    #playTrack(
        playlistIndex: number,
        startSeconds = 0,
        slot?: LivePosition
    ): Promise<void> {
        const version = ++this.#trackVersion;

        this.#playlist.setIndex(playlistIndex);

        const queuedTrack = this.#playlist.getCurrentTrack();

        if (queuedTrack == null) {
            return Promise.resolve();
        }

        const track =
            queuedTrack.layerMix != null && this.#previewMix != null
                ? { ...queuedTrack, layerMix: this.#previewMix }
                : queuedTrack;

        if (Player.#active !== this) {
            Player.#active?.stop();
            Player.#active = this;
            this.#mediaSession.setActions({
                // The OS session stays "playing" to retain its controls; both
                // actions toggle the application's muted state.
                onPause: () => {
                    void this.toggle();
                },
                onPlay: () => {
                    void this.toggle();
                },
            });
        }

        this.#mediaSession.setTrack(track);
        this.#mediaSession.setPlaybackState("playing");
        this.#publish({
            error: undefined,
            positionSeconds: startSeconds,
            track,
        });

        this.#preparation = this.#audioEngine
            .load(track, {
                onPositionUpdate: (seconds: number) => {
                    if (version !== this.#trackVersion) {
                        return;
                    }

                    this.#mediaSession.updatePosition(seconds, track);
                    this.#publish({ positionSeconds: seconds });
                },
                onTrackEnd: () => {
                    if (version === this.#trackVersion) {
                        this.#playNext();
                    }
                },
            })
            .then(async () => {
                if (version !== this.#trackVersion) {
                    return;
                }

                if (this.#stationPlayback) {
                    const live = await this.stationSource?.resolve(
                        this.#controller.signal
                    );

                    if (version !== this.#trackVersion || live == null) {
                        return;
                    }

                    // Loading may have crossed one or several Track ends.
                    // Prepare the current Track before allowing audio to start.
                    if (
                        live.trackIndex !== playlistIndex ||
                        live.startsAtMs !== slot?.startsAtMs
                    ) {
                        return this.#playTrack(
                            live.trackIndex,
                            live.offsetSeconds,
                            live
                        );
                    }

                    this.#audioEngine.start(live.offsetSeconds);
                    this.#publish({ positionSeconds: live.offsetSeconds });

                    return;
                }

                this.#audioEngine.start(startSeconds);
            })
            .catch((error: unknown) => {
                if (version !== this.#trackVersion) {
                    return;
                }

                this.#fail(error);
            });

        return this.#preparation;
    }

    #publish(changes: Partial<PlayerState>): void {
        const now = Date.now();

        this.#state = {
            ...this.#state,
            ...changes,
            nowMs: this.#stationPlayback
                ? (this.stationSource?.nowMs() ?? now)
                : now,
        };

        this.#listeners.forEach((listener) => listener());
    }

    #setPlaying(isPlaying: boolean): void {
        if ((this.#disposed && isPlaying) || this.isPlaying === isPlaying) {
            return;
        }

        this.#audioEngine.setMuted(!isPlaying);
        this.#publish({
            error: isPlaying ? undefined : this.#state.error,
            isPlaying,
        });
    }
}

export { Player };
export type { PlayerState };
