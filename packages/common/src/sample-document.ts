import type { SampleMetadata } from "./types/sample-metadata.js";
import type { Sample } from "./types/sample.js";
import { DrumRoles } from "./playback/drum-role.js";
import { SongDocument } from "./song-document.js";
import {
    FitLabels,
    FitStrategies,
    SampleTypes,
} from "./types/sample-metadata.js";
import { Values } from "./values.js";

class SampleDocument {
    static parse(input: unknown): Sample {
        if (
            !Values.record(input) ||
            !SongDocument.validId(input.id) ||
            !Values.text(input.name) ||
            !Values.text(input.audioUrl)
        ) {
            throw new Error("Invalid sample record");
        }

        this.parseMetadata(input.metadata);

        return input as Sample;
    }

    static parseMetadata(input: unknown): SampleMetadata {
        if (
            !Values.record(input) ||
            !Values.positive(input.duration) ||
            !(input.bars === null || Values.positive(input.bars)) ||
            !(input.key === null || Values.text(input.key)) ||
            !(input.mode === null || Values.text(input.mode)) ||
            !Values.oneOf(FitLabels, input.fit) ||
            !Values.oneOf(FitStrategies, input.fitStrategy) ||
            !Values.oneOf(SampleTypes, input.type) ||
            !Values.unit(input.fitConfidence) ||
            !Values.unit(input.keyConfidence) ||
            !Values.list(input.tags, Values.text) ||
            ["bank", "group", "variantOf"].some(
                (key) => !Values.optional(input[key], Values.text)
            ) ||
            ["gain", "semitones"].some(
                (key) => !Values.optional(input[key], Values.finite)
            ) ||
            !(input.pitch == null || Values.text(input.pitch)) ||
            !Values.optional(input.role, (role) =>
                Values.oneOf(DrumRoles, role)
            ) ||
            !Values.optional(input.slices, (slices) =>
                Values.list(
                    slices,
                    (slice) =>
                        Values.nonnegative(slice) &&
                        slice < (input.duration as number)
                )
            )
        ) {
            throw new Error("Invalid prepared sample metadata");
        }

        return input as SampleMetadata;
    }
}

export { SampleDocument };
