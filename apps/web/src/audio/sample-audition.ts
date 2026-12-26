import type { PreparedSample } from "@beets/common";
import { sortBy } from "lodash-es";
import * as Tone from "tone";
import { SampleBuffers } from "@/audio/sample-buffers";

type AuditionSnapshot = Readonly<{
    error?: string;
    loadingId?: string;
    playingId?: string;
}>;

type Drone = { key: string; mode: null | string };

type AuditionPlaybackOptions = {
    duration?: number;
    gain?: number;
    offset?: number;
};

type AuditionOptions = { drone?: Drone } & AuditionPlaybackOptions;

/** Semitones between the reference drone and a proposed key. */
const NOTE_OFFSETS: Record<string, number> = {
    A: 9,
    Ab: 8,
    B: 11,
    Bb: 10,
    C: 0,
    D: 2,
    Db: 1,
    E: 4,
    Eb: 3,
    F: 5,
    G: 7,
    Gb: 6,
};

const DRONE_ROOT_HZ = 130.81;

/**
 * One-off playback for the admin screens, outside the transport. The drone
 * plays a triad in the proposed key, so a wrong key sounds wrong.
 */
class SampleAudition {
    static #current: Tone.ToneBufferSource | undefined;

    static #drone: Tone.PolySynth | undefined;

    static #listeners = new Set<() => void>();

    static #request = 0;

    static #state: AuditionSnapshot = {};

    /**
     * Replaces active and pending auditions. Failures are published as
     * state.error.
     */
    static play(
        sample: PreparedSample,
        options: AuditionPlaybackOptions = {}
    ): Promise<void> {
        return this.#play(sample, options);
    }

    /**
     * Starts a sample and its triad together. Failures are published as
     * state.error.
     */
    static playAgainstDrone(
        sample: PreparedSample,
        key: string,
        mode: null | string
    ): Promise<void> {
        return this.#play(sample, { drone: { key, mode } });
    }

    /** Invalidates pending requests and disposes both sample and drone. */
    static stop(): void {
        this.#request++;
        this.#disposeAudio();
        this.#setState({});
    }

    /** The last observer leaving ends the audition, including pending work. */
    static subscribe(listener: () => void): () => void {
        this.#listeners.add(listener);

        return () => {
            if (
                this.#listeners.delete(listener) &&
                this.#listeners.size === 0
            ) {
                this.stop();
            }
        };
    }

    /** Toggles from the current snapshot, even before React has rendered it. */
    static toggle(
        sample: PreparedSample,
        options?: AuditionPlaybackOptions
    ): Promise<void> {
        const { loadingId, playingId } = this.#state;

        if (sample.id === playingId || sample.id === loadingId) {
            this.stop();

            return Promise.resolve();
        }

        return this.play(sample, options);
    }

    /** Root, third and fifth, minor third when the mode is minor. */
    static triadFrequencies(key: string, mode: null | string): number[] {
        const root = NOTE_OFFSETS[key] ?? 0;
        const third = mode === "minor" ? 3 : 4;

        return [0, third, 7].map(
            (interval) => DRONE_ROOT_HZ * 2 ** ((root + interval) / 12)
        );
    }

    /** Keys the drone can be built on, in semitone order. */
    static get keys(): string[] {
        return sortBy(Object.entries(NOTE_OFFSETS), ([, left]) => left).map(
            ([key]) => key
        );
    }

    /** The sample playing right now, so a list can show what to stop. */
    static get playingId(): string | undefined {
        return this.#state.playingId;
    }

    /** Stable immutable snapshot for useSyncExternalStore. */
    static get state(): AuditionSnapshot {
        return this.#state;
    }

    static #disposeAudio(): void {
        const source = this.#current;

        this.#current = undefined;

        if (source != null) {
            // Stop can fire onended; this method already owns disposal.
            source.onended = () => undefined;
            source.stop();
            source.dispose();
        }

        this.#disposeDrone();
    }

    static #disposeDrone(): void {
        const drone = this.#drone;

        this.#drone = undefined;
        drone?.releaseAll();
        drone?.dispose();
    }

    static async #play(
        sample: PreparedSample,
        options: AuditionOptions
    ): Promise<void> {
        const { drone, duration, gain, offset = 0 } = options;
        const request = ++this.#request;

        this.#disposeAudio();
        this.#setState({ loadingId: sample.id });

        try {
            await Tone.start();

            if (request !== this.#request) {
                return;
            }

            await SampleBuffers.load([sample]);

            if (request !== this.#request) {
                return;
            }

            const buffer = SampleBuffers.get(sample.id);

            if (buffer == null) {
                throw new Error("Sample buffer is unavailable.");
            }

            if (drone != null) {
                const synth = new Tone.PolySynth(Tone.Synth, {
                    envelope: {
                        attack: 0.4,
                        decay: 0.2,
                        release: 1.2,
                        sustain: 0.8,
                    },
                    oscillator: { type: "triangle" },
                    volume: -22,
                }).toDestination();

                this.#drone = synth;
                synth.triggerAttack(
                    this.triadFrequencies(drone.key, drone.mode)
                );
            }

            const source = new Tone.ToneBufferSource({
                url: buffer,
            }).toDestination();

            source.onended = () => {
                if (this.#current !== source) {
                    return;
                }

                source.dispose();
                this.#current = undefined;
                this.#disposeDrone();
                this.#setState({});
            };

            try {
                source.start(Tone.now(), offset, duration, gain);
            } catch (error) {
                // A source that failed to start cannot be stopped in Tone.js.
                source.onended = () => undefined;
                source.dispose();
                throw error;
            }

            this.#current = source;
            this.#setState({ playingId: sample.id });
        } catch (failure) {
            if (request === this.#request) {
                this.#disposeAudio();

                const message =
                    failure instanceof Error
                        ? failure.message
                        : String(failure);

                this.#setState({
                    error: `Could not audition ${sample.id}: ${message}`,
                });
            }
        }
    }

    static #setState(state: AuditionSnapshot): void {
        const previous = this.#state;

        if (
            previous.error === state.error &&
            previous.loadingId === state.loadingId &&
            previous.playingId === state.playingId
        ) {
            return;
        }

        this.#state = state;

        this.#listeners.forEach((listener) => listener());
    }
}

export { SampleAudition };
export type { AuditionPlaybackOptions, AuditionSnapshot };
