import type { PreparedSample } from "@beets/common";
import {
    record,
    text,
    positive,
    nonnegative,
    list,
    optional,
    finite,
    drumRole,
    dictionary,
} from "./values.ts";

function validSampleLibrary(
    value: unknown
): value is Record<string, PreparedSample> {
    return dictionary(value, validSample);
}

function validSample(value: unknown): value is PreparedSample {
    if (!record(value)) {
        return false;
    }

    return (
        text(value.id) &&
        text(value.file) &&
        positive(value.duration) &&
        (value.bars === null || positive(value.bars)) &&
        (value.key === null || text(value.key)) &&
        (value.mode === null || text(value.mode)) &&
        ["ambience", "near-miss", "one-shot", "rhythmic", "texture"].includes(
            String(value.fit)
        ) &&
        ["loop", "stretch", "trim-crossfade", "trim-fade"].includes(
            String(value.fitStrategy)
        ) &&
        ["ambience", "chop-source", "loop", "one-shot"].includes(
            String(value.type)
        ) &&
        nonnegative(value.fitConfidence) &&
        nonnegative(value.keyConfidence) &&
        list(value.tags, text) &&
        ["bank", "group", "variantOf"].every((key) =>
            optional(value[key], text)
        ) &&
        ["gain", "semitones"].every((key) => optional(value[key], finite)) &&
        optional(value.role, drumRole) &&
        optional(value.pitch, (pitch) => pitch === null || text(pitch)) &&
        optional(value.slices, (slices) => list(slices, nonnegative))
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { validSampleLibrary };
