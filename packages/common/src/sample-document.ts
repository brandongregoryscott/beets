import { isEmpty, isNumber, isString } from "lodash-es";
import type { SampleMetadata } from "./types/sample-metadata.js";
import type { Sample } from "./types/sample.js";
import { SongDocument } from "./song-document.js";
import { SampleTypes } from "./types/sample-metadata.js";

const SAMPLE_TYPES: readonly string[] = Object.values(SampleTypes);

class SampleDocument {
    static parse(input: unknown): Sample {
        if (
            !record(input) ||
            !SongDocument.validId(input.id) ||
            !text(input.name) ||
            !text(input.audioUrl)
        ) {
            throw new Error("Invalid sample record");
        }

        this.parseMetadata(input.metadata);

        return input as Sample;
    }

    static parseMetadata(input: unknown): SampleMetadata {
        if (
            !record(input) ||
            !positive(input.duration) ||
            !(input.bars === null || positive(input.bars)) ||
            !(input.key === null || text(input.key)) ||
            !(input.mode === null || text(input.mode)) ||
            ![
                "ambience",
                "near-miss",
                "one-shot",
                "rhythmic",
                "texture",
            ].includes(String(input.fit)) ||
            !["loop", "stretch", "trim-crossfade", "trim-fade"].includes(
                String(input.fitStrategy)
            ) ||
            !SAMPLE_TYPES.includes(String(input.type)) ||
            !unit(input.fitConfidence) ||
            !unit(input.keyConfidence) ||
            !Array.isArray(input.tags) ||
            !input.tags.every(text) ||
            ["bank", "group", "variantOf"].some(
                (key) => input[key] !== undefined && !text(input[key])
            ) ||
            ["gain", "semitones"].some(
                (key) => input[key] !== undefined && !finite(input[key])
            ) ||
            (input.pitch !== undefined &&
                input.pitch !== null &&
                !text(input.pitch)) ||
            (input.role !== undefined &&
                ![
                    "clap",
                    "closed-hat",
                    "crash",
                    "kick",
                    "open-hat",
                    "percussion",
                    "ride",
                    "rimshot",
                    "shaker",
                    "snare",
                    "tom",
                ].includes(String(input.role))) ||
            (input.slices !== undefined &&
                (!Array.isArray(input.slices) ||
                    !input.slices.every(
                        (slice) =>
                            finite(slice) &&
                            slice >= 0 &&
                            slice < (input.duration as number)
                    )))
        ) {
            throw new Error("Invalid prepared sample metadata");
        }

        return input as SampleMetadata;
    }
}

function record(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
    return isString(value) && !isEmpty(value.trim());
}

function finite(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value);
}

function positive(value: unknown): value is number {
    return finite(value) && value > 0;
}

function unit(value: unknown): value is number {
    return finite(value) && value >= 0 && value <= 1;
}

export { SampleDocument };
