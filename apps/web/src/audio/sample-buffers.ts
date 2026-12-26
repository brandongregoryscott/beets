import type { PreparedSample } from "@beets/common";
import * as Tone from "tone";

/**
 * Loads and caches decoded samples. Never evicted, because re-decoding
 * mid-track would be audible.
 */
class SampleBuffers {
    static #cache = new Map<string, Tone.ToneAudioBuffer>();

    static #pending = new Map<string, Promise<void>>();

    static get(sampleId: string): Tone.ToneAudioBuffer | undefined {
        return this.#cache.get(sampleId);
    }

    /** Resolves once every sample is decoded. */
    static async load(samples: PreparedSample[]): Promise<void> {
        await Promise.all(
            samples.map((sample) => {
                if (this.#cache.has(sample.id)) {
                    return Promise.resolve();
                }

                const current = this.#pending.get(sample.id);

                if (current != null) {
                    return current;
                }

                const pending = this.#loadSample(sample).finally(() => {
                    this.#pending.delete(sample.id);
                });

                this.#pending.set(sample.id, pending);

                return pending;
            })
        );
    }

    static async loadIds(
        sampleIds: string[],
        library: Record<string, PreparedSample> = {}
    ): Promise<void> {
        const samples = sampleIds.flatMap((sampleId) => {
            const sample = library[sampleId];

            if (sample == null) {
                throw new Error(`Missing sample: ${sampleId}`);
            }

            return [sample];
        });

        await this.load(samples);
    }

    static async #loadSample(sample: PreparedSample): Promise<void> {
        const buffer = new Tone.ToneAudioBuffer();

        try {
            await buffer.load(sample.file);

            this.#cache.set(sample.id, buffer);
        } catch (error) {
            buffer.dispose();
            throw error;
        }
    }
}

export { SampleBuffers };
