import { isPlainObject, isString, uniq } from "lodash-es";
import type { SongDefinition } from "./types/song-definition.js";
import type { SongEvent } from "./types/song-event.js";
import type { Song } from "./types/song.js";
import { ADJECTIVES, NOUNS } from "./constants/index.js";
import { Values } from "./values.js";

/** Rendered durations are rounded, so allow a millisecond. */
const DURATION_TOLERANCE_SECONDS = 0.001;

/** Shared validation for CLI output, editor imports and API writes. */
class SongDocument {
    static durationSeconds(definition: SongDefinition): number {
        return (definition.lengthBeats * 60) / definition.bpm;
    }

    /** Whether an event starts and ends inside its sample. */
    static eventFitsSample(
        event: Pick<SongEvent, "durationSeconds" | "offsetSeconds">,
        sampleSeconds: number
    ): boolean {
        const end = event.offsetSeconds + (event.durationSeconds ?? 0);

        return (
            event.offsetSeconds < sampleSeconds &&
            end <= sampleSeconds + DURATION_TOLERANCE_SECONDS
        );
    }

    static generateTitle(random = Math.random, previousTitle?: string): string {
        const index = Math.floor(random() * ADJECTIVES.length * NOUNS.length);
        const adjective = ADJECTIVES[Math.floor(index / NOUNS.length)];
        const nounIndex = index % NOUNS.length;
        const title = `${adjective} ${NOUNS[nounIndex]}`;

        return title === previousTitle
            ? `${adjective} ${NOUNS[(nounIndex + 1) % NOUNS.length]}`
            : title;
    }

    static parse(input: unknown): Song {
        if (
            !Values.record(input) ||
            !this.validId(input.id) ||
            !Values.text(input.title) ||
            input.title.length > 200
        ) {
            throw new Error(
                "A song needs a valid record ID and title (1–200 characters)"
            );
        }

        this.#definition(input.definition);

        return input as Song;
    }

    static sampleIds(definition: SongDefinition): string[] {
        return uniq([
            ...definition.layers.flatMap((layer) =>
                layer.events.map((event) => event.sampleId)
            ),
            ...definition.ambience.map((bed) => bed.sampleId),
        ]);
    }

    static validId(value: unknown): value is string {
        return isString(value) && /^[a-z0-9]{15}$/.test(value);
    }

    static #definition(value: unknown): void {
        if (
            !Values.record(value) ||
            value.schemaVersion !== 1 ||
            value.beatsPerBar !== 4 ||
            !Values.positive(value.bpm) ||
            value.bpm > 300 ||
            !Values.positive(value.lengthBeats) ||
            value.lengthBeats > 65536 ||
            !Values.nonnegative(value.fadeOutSeconds) ||
            value.fadeOutSeconds > (value.lengthBeats * 60) / value.bpm ||
            !Values.text(value.key) ||
            !Values.text(value.mode) ||
            !Array.isArray(value.layers) ||
            !Array.isArray(value.ambience) ||
            !Array.isArray(value.sections)
        ) {
            throw new Error(
                "Invalid song definition or unsupported schema version"
            );
        }

        const layerIds = new Set<string>();
        const eventIds = new Set<string>();

        for (const layer of value.layers) {
            if (
                !Values.record(layer) ||
                !Values.text(layer.id) ||
                layerIds.has(layer.id) ||
                !Values.text(layer.name) ||
                !Values.unit(layer.gain) ||
                !Array.isArray(layer.events)
            ) {
                throw new Error("Invalid or duplicate song layer");
            }

            layerIds.add(layer.id);

            if (
                layer.sampleGains !== undefined &&
                (!isPlainObject(layer.sampleGains) ||
                    !Values.record(layer.sampleGains) ||
                    Object.entries(layer.sampleGains).some(
                        ([id, gain]) => !this.validId(id) || !Values.unit(gain)
                    ))
            ) {
                throw new Error("Invalid song sample gain");
            }

            for (const event of layer.events) {
                if (
                    !Values.record(event) ||
                    !Values.text(event.id) ||
                    eventIds.has(event.id) ||
                    !this.validId(event.sampleId) ||
                    !Values.nonnegative(event.atBeat) ||
                    event.atBeat >= value.lengthBeats ||
                    !Values.nonnegative(event.offsetSeconds) ||
                    !Values.positive(event.playbackRate) ||
                    event.playbackRate > 16 ||
                    !Values.unit(event.velocity) ||
                    !Values.nonnegative(event.fadeInSeconds) ||
                    !Values.nonnegative(event.fadeOutSeconds) ||
                    (event.durationSeconds !== undefined &&
                        !Values.positive(event.durationSeconds))
                ) {
                    throw new Error("Invalid or duplicate song event");
                }

                eventIds.add(event.id);
            }
        }

        for (const bed of value.ambience) {
            if (
                !Values.record(bed) ||
                !this.validId(bed.sampleId) ||
                !Values.unit(bed.gain) ||
                !Values.nonnegative(bed.fadeSeconds)
            ) {
                throw new Error("Invalid song ambience");
            }
        }

        const sectionIds = new Set<string>();

        for (const section of value.sections) {
            if (
                !Values.record(section) ||
                !Values.text(section.id) ||
                sectionIds.has(section.id) ||
                !Values.text(section.name) ||
                !Values.nonnegative(section.startBeat) ||
                !Values.positive(section.lengthBeats) ||
                section.startBeat + section.lengthBeats > value.lengthBeats
            ) {
                throw new Error("Invalid song section");
            }

            sectionIds.add(section.id);
        }
    }
}

export { SongDocument };
