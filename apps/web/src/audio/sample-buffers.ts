import type { PreparedSample } from "@beets/common";
import * as Tone from "tone";

/**
 * Loads and caches decoded samples. Never evicted, because re-decoding
 * mid-track would be audible.
 */
class SampleBuffers {
    static #cache = new Map<string, Tone.ToneAudioBuffer>();

    static #generation = 0;

    static #library: Record<string, PreparedSample> = {};

    static #pending = new Map<string, Promise<void>>();

    /** Explicit cache teardown for the application lifetime, after all consumers stop. */
    static clear(): void {
        this.#generation++;
        this.#pending.clear();

        this.#cache.forEach((buffer) => {
            buffer.dispose();
        });

        this.#cache.clear();
    }

    static get(sampleId: string): Tone.ToneAudioBuffer | undefined {
        return this.#cache.get(sampleId);
    }

    static has(sampleId: string): boolean {
        return this.#cache.has(sampleId);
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

                const pending = this.#loadSample(
                    sample,
                    this.#generation
                ).finally(() => {
                    if (this.#pending.get(sample.id) === pending) {
                        this.#pending.delete(sample.id);
                    }
                });

                this.#pending.set(sample.id, pending);

                return pending;
            })
        );
    }

    /** Loads by id through the registered library. */
    static async loadIds(sampleIds: string[]): Promise<void> {
        const samples = sampleIds.flatMap((sampleId) => {
            const sample = this.#library[sampleId];

            if (sample == null) {
                throw new Error(`Missing sample: ${sampleId}`);
            }

            return [sample];
        });

        await this.load(samples);
    }

    static register(library: Record<string, PreparedSample>): void {
        this.#library = { ...this.#library, ...library };
    }

    static setLibrary(library: Record<string, PreparedSample>): void {
        this.#library = library;
    }

    static async #loadSample(
        sample: PreparedSample,
        generation: number
    ): Promise<void> {
        const buffer = new Tone.ToneAudioBuffer();

        try {
            await buffer.load(sample.file);

            if (generation !== this.#generation) {
                buffer.dispose();

                return;
            }

            this.#cache.set(sample.id, buffer);
        } catch (error) {
            buffer.dispose();
            throw error;
        }
    }
}

export { SampleBuffers };
