import { uniq, isEmpty, isString, isNumber, isPlainObject } from "lodash-es";
import type { SongDefinition } from "./types/song-definition.js";
import type { Song } from "./types/song.js";
import { ADJECTIVES, NOUNS } from "./constants/index.js";

/** Shared validation for CLI output, editor imports and API writes. */
class SongDocument {
    static durationSeconds(definition: SongDefinition): number {
        return (definition.lengthBeats * 60) / definition.bpm;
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
            !record(input) ||
            !this.validId(input.id) ||
            !text(input.title) ||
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
            !record(value) ||
            value.schemaVersion !== 1 ||
            value.beatsPerBar !== 4 ||
            !positive(value.bpm) ||
            value.bpm > 300 ||
            !positive(value.lengthBeats) ||
            value.lengthBeats > 65536 ||
            !nonnegative(value.fadeOutSeconds) ||
            value.fadeOutSeconds > (value.lengthBeats * 60) / value.bpm ||
            !text(value.key) ||
            !text(value.mode) ||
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
                !record(layer) ||
                !text(layer.id) ||
                layerIds.has(layer.id) ||
                !text(layer.name) ||
                !unit(layer.gain) ||
                !Array.isArray(layer.events)
            ) {
                throw new Error("Invalid or duplicate song layer");
            }

            layerIds.add(layer.id);

            if (
                layer.sampleGains !== undefined &&
                (!isPlainObject(layer.sampleGains) ||
                    !record(layer.sampleGains) ||
                    Object.entries(layer.sampleGains).some(
                        ([id, gain]) => !this.validId(id) || !unit(gain)
                    ))
            ) {
                throw new Error("Invalid song sample gain");
            }

            for (const event of layer.events) {
                if (
                    !record(event) ||
                    !text(event.id) ||
                    eventIds.has(event.id) ||
                    !this.validId(event.sampleId) ||
                    !nonnegative(event.atBeat) ||
                    event.atBeat >= value.lengthBeats ||
                    !nonnegative(event.offsetSeconds) ||
                    !positive(event.playbackRate) ||
                    event.playbackRate > 16 ||
                    !unit(event.velocity) ||
                    !nonnegative(event.fadeInSeconds) ||
                    !nonnegative(event.fadeOutSeconds) ||
                    (event.durationSeconds !== undefined &&
                        !positive(event.durationSeconds))
                ) {
                    throw new Error("Invalid or duplicate song event");
                }

                eventIds.add(event.id);
            }
        }

        for (const bed of value.ambience) {
            if (
                !record(bed) ||
                !this.validId(bed.sampleId) ||
                !unit(bed.gain) ||
                !nonnegative(bed.fadeSeconds)
            ) {
                throw new Error("Invalid song ambience");
            }
        }

        const sectionIds = new Set<string>();

        for (const section of value.sections) {
            if (
                !record(section) ||
                !text(section.id) ||
                sectionIds.has(section.id) ||
                !text(section.name) ||
                !nonnegative(section.startBeat) ||
                !positive(section.lengthBeats) ||
                section.startBeat + section.lengthBeats > value.lengthBeats
            ) {
                throw new Error("Invalid song section");
            }

            sectionIds.add(section.id);
        }
    }
}

function record(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
    return isString(value) && !isEmpty(value.trim());
}

function nonnegative(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value) && value >= 0;
}

function positive(value: unknown): value is number {
    return nonnegative(value) && value > 0;
}

function unit(value: unknown): value is number {
    return nonnegative(value) && value <= 1;
}

export { SongDocument };
