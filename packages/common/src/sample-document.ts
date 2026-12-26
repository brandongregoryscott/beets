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
            !Values.isRecord(input) ||
            !SongDocument.validId(input.id) ||
            !Values.isText(input.name) ||
            !Values.isText(input.audioUrl)
        ) {
            throw new Error("Invalid sample record");
        }

        this.parseMetadata(input.metadata);

        return input as Sample;
    }

    static parseMetadata(input: unknown): SampleMetadata {
        if (
            !Values.isRecord(input) ||
            !Values.isPositive(input.duration) ||
            !(input.bars === null || Values.isPositive(input.bars)) ||
            !(input.key === null || Values.isText(input.key)) ||
            !(input.mode === null || Values.isText(input.mode)) ||
            !Values.isOneOf(FitLabels, input.fit) ||
            !Values.isOneOf(FitStrategies, input.fitStrategy) ||
            !Values.isOneOf(SampleTypes, input.type) ||
            !Values.isUnit(input.fitConfidence) ||
            !Values.isUnit(input.keyConfidence) ||
            !Values.isListOf(input.tags, Values.isText) ||
            ["bank", "group", "variantOf"].some(
                (key) => !Values.isOptional(input[key], Values.isText)
            ) ||
            ["gain", "semitones"].some(
                (key) => !Values.isOptional(input[key], Values.isFinite)
            ) ||
            !(input.pitch == null || Values.isText(input.pitch)) ||
            !Values.isOptional(input.role, (role) =>
                Values.isOneOf(DrumRoles, role)
            ) ||
            !Values.isOptional(input.slices, (slices) =>
                Values.isListOf(
                    slices,
                    (slice) =>
                        Values.isNonnegative(slice) &&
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
