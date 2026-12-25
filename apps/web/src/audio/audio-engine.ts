import type {
    CompiledTrack,
    SongLayerMix,
    CompiledTrigger,
} from "@beets/common";
import { isEmpty } from "lodash-es";
import * as Tone from "tone";
import { SampleBuffers } from "@/audio/sample-buffers";
import { TriggerEngine } from "@/audio/trigger-engine";

type AudioEngineCallbacks = {
    onPositionUpdate: (seconds: number) => void;
    onTrackEnd: () => void;
};

/** How often the position callback and fade-out are recalculated. */
const UPDATE_INTERVAL_SECONDS = 0.1;

/**
 * Manages the Tone.js pipeline: gain, buffers, transport scheduling and
 * fade-out. Fade and mute use separate gain nodes so pausing mid-fade restores
 * the right level.
 */
class AudioEngine {
    /**
     * Non-zero so the OS does not detect silence and drop the media session.
     */
    static readonly #MUTED_GAIN = 0.001;

    #ambience: Tone.Player[] = [];

    #callbacks: AudioEngineCallbacks | undefined;

    #context: Tone.BaseContext | undefined;

    #events: number[] = [];

    #fade: Tone.Gain | undefined;

    #gain: Tone.Gain | undefined;

    #isMuted: boolean = false;

    #layerMix = new Map<string, SongLayerMix>();

    #loadVersion = 0;

    #sampleTrackGains = new Map<string, Map<string, Tone.Gain>>();

    constructor(context?: Tone.BaseContext) {
        this.#context = context;
    }

    /**
     * Loads the track's samples before scheduling, so the first bar is not
     * silent. The caller starts playback.
     */
    async load(
        track: CompiledTrack,
        callbacks: AudioEngineCallbacks
    ): Promise<void> {
        this.stop();

        const version = this.#loadVersion;

        if (track.layerMix != null) {
            this.setLayerMix(track.layerMix);
        }

        try {
            if (!(this.#context?.isOffline ?? Tone.getContext().isOffline)) {
                await Tone.start();
            }

            if (version !== this.#loadVersion) {
                return;
            }

            if (track.assets != null) {
                SampleBuffers.register(track.assets);
            }

            await SampleBuffers.loadIds(track.sampleIds);

            if (version !== this.#loadVersion) {
                return;
            }
        } catch (error) {
            if (version === this.#loadVersion) {
                throw error;
            }

            return;
        }

        this.#callbacks = callbacks;

        const gain = new Tone.Gain(
            this.#context == null ? {} : { context: this.#context }
        );
        const fade = new Tone.Gain(
            this.#context == null ? {} : { context: this.#context }
        );

        this.#gain = gain;
        this.#fade = fade;
        fade.connect(gain);
        gain.connect(this.#context?.destination ?? Tone.Destination);

        const transport = this.#context?.transport ?? Tone.Transport;

        transport.bpm.value = track.bpm;
        transport.swing = track.swing;
        this.#events.push(
            ...TriggerEngine.schedule({
                context: this.#context,
                destination:
                    track.layerMix == null
                        ? fade
                        : (trigger) => this.#sampleTrackGain(trigger, fade),
                triggers: track.triggers,
            })
        );
        this.#startAmbience(track, fade);
        this.#scheduleTransportEvents(track);
    }

    setLayerMix(layers: readonly SongLayerMix[]): void {
        this.#layerMix = new Map(layers.map((layer) => [layer.id, layer]));

        for (const [layer, tracks] of this.#sampleTrackGains) {
            for (const [sampleId, node] of tracks) {
                const gain = this.#sampleTrackLevel(layer, sampleId);

                if (node.gain.value !== gain) {
                    node.gain.value = gain;
                }
            }
        }
    }

    setMuted(muted: boolean): void {
        this.#isMuted = muted;

        if (this.#gain != null) {
            this.#gain.gain.value = muted ? AudioEngine.#MUTED_GAIN : 1;
        }
    }

    start(startSeconds = 0): void {
        const gainValue = this.#isMuted ? AudioEngine.#MUTED_GAIN : 1;

        if (this.#gain != null) {
            this.#gain.gain.value = gainValue;
        }

        // Starting behind Tone's lookahead can skip the first repeat events,
        // leaving position updates permanently unscheduled.
        (this.#context?.transport ?? Tone.Transport).start(
            this.#context?.now() ?? Tone.now(),
            startSeconds
        );
    }

    stop(): void {
        this.#loadVersion++;

        const transport = this.#context?.transport ?? Tone.Transport;

        const events = this.#events;

        this.#events = [];

        for (const id of events) {
            transport.clear(id);
        }

        if (!isEmpty(events)) {
            transport.stop(this.#context?.immediate() ?? Tone.immediate());
        }

        this.#ambience.forEach((player) => {
            player.stop();
            player.dispose();
        });

        this.#ambience = [];

        for (const tracks of this.#sampleTrackGains.values()) {
            for (const node of tracks.values()) {
                node.dispose();
            }
        }

        this.#sampleTrackGains.clear();
        this.#layerMix.clear();

        this.#fade?.disconnect();
        this.#fade?.dispose();
        this.#fade = undefined;
        this.#gain?.disconnect();
        this.#gain?.dispose();
        this.#gain = undefined;
    }

    #sampleTrackGain(
        trigger: CompiledTrigger,
        destination: Tone.Gain
    ): Tone.Gain {
        const { layer, sampleId } = trigger;
        let tracks = this.#sampleTrackGains.get(layer);

        if (tracks == null) {
            tracks = new Map();
            this.#sampleTrackGains.set(layer, tracks);
        }

        let node = tracks.get(sampleId);

        if (node == null) {
            node = new Tone.Gain({
                ...(this.#context == null ? {} : { context: this.#context }),
                gain: this.#sampleTrackLevel(layer, sampleId),
            }).connect(destination);
            tracks.set(sampleId, node);
        }

        return node;
    }

    #sampleTrackLevel(layerId: string, sampleId: string): number {
        const mix = this.#layerMix.get(layerId);

        return (mix?.gain ?? 1) * (mix?.sampleGains?.[sampleId] ?? 1);
    }

    /** Position callback plus the end-of-track fade, on one repeating event. */
    #scheduleTransportEvents(track: CompiledTrack): void {
        const version = this.#loadVersion;
        const transport = this.#context?.transport ?? Tone.Transport;
        const offline = this.#context?.isOffline ?? Tone.getContext().isOffline;
        const length = track.durationSeconds;
        const fadeBegin = length - track.fadeOutDuration;

        this.#events.push(
            transport.schedule((time) => {
                // Tone invokes scheduled callbacks ahead of audible time. Resolve
                // the next Station position only when this Track actually ends.
                if (offline) {
                    return;
                }

                setTimeout(
                    () => {
                        if (version === this.#loadVersion) {
                            this.#callbacks?.onTrackEnd();
                        }
                    },
                    Math.max(0, Math.ceil((time - Tone.immediate()) * 1000))
                );
            }, length)
        );

        this.#events.push(
            transport.scheduleRepeat((time) => {
                if (version !== this.#loadVersion) {
                    return;
                }

                const seconds = transport.getSecondsAtTime(time);

                this.#callbacks?.onPositionUpdate(seconds);

                if (this.#fade == null) {
                    return;
                }

                const remaining = length - seconds;

                this.#fade.gain.value =
                    seconds < fadeBegin || track.fadeOutDuration === 0
                        ? 1
                        : Math.max(0, remaining / track.fadeOutDuration);
            }, UPDATE_INTERVAL_SECONDS)
        );
    }

    /** Ambience has no tempo, so it loops freely instead of being scheduled. */
    #startAmbience(track: CompiledTrack, destination: Tone.InputNode): void {
        this.#ambience = track.ambience.flatMap((entry) => {
            const buffer = SampleBuffers.get(entry.sampleId);

            if (buffer == null) {
                return [];
            }

            const player = new Tone.Player({
                ...(this.#context == null ? {} : { context: this.#context }),
                fadeIn: entry.fadeSeconds,
                fadeOut: entry.fadeSeconds,
                loop: true,
                url: buffer,
                volume: Tone.gainToDb(entry.volume),
            })
                .connect(destination)
                .sync();

            player.start(0);

            return [player];
        });
    }
}

export { AudioEngine };
