import type { StationConfig } from "../../types/station.ts";
import {
    positiveInteger,
    record,
    text,
    positive,
    nonnegative,
    count,
    list,
    optional,
    dictionary,
    drumRole,
} from "./values.ts";

function validStation(value: unknown): value is StationConfig {
    if (!record(value) || !record(value.arrangement) || !record(value.layers)) {
        return false;
    }

    const { arrangement, layers } = value;

    const layer = (
        input: unknown,
        check: (entry: Record<string, unknown>) => boolean
    ) =>
        optional(
            input,
            (entry) =>
                record(entry) &&
                optional(entry.volume, nonnegative) &&
                optional(entry.group, text) &&
                check(entry)
        );

    return (
        text(value.id) &&
        text(value.name) &&
        positive(value.bpm) &&
        nonnegative(value.fadeOutDuration) &&
        nonnegative(value.repitchTolerance) &&
        count(arrangement.intro) &&
        count(arrangement.outro) &&
        validRange(arrangement.measures) &&
        layer(
            layers.drums,
            (entry) =>
                text(entry.genre) &&
                ["fill", "humanize", "swing"].every((key) =>
                    optional(entry[key], nonnegative)
                ) &&
                optional(entry.roles, (roles) => list(roles, drumRole)) &&
                optional(entry.subdiv, text)
        ) &&
        layer(layers.chops, (entry) => text(entry.genre)) &&
        layer(
            layers.bass,
            (entry) =>
                list(entry.patterns, text) &&
                optional(entry.rootPitch, text) &&
                optional(entry.subdiv, text)
        ) &&
        layer(layers.loops, () => true) &&
        layer(
            layers.fx,
            (entry) =>
                optional(entry.onSection, nonnegative) &&
                optional(entry.perBar, nonnegative)
        ) &&
        layer(
            layers.ambience,
            (entry) =>
                nonnegative(entry.volume) &&
                optional(entry.sampleIds, (ids) => list(ids, text))
        ) &&
        optional(
            value.sections,
            (sections) =>
                record(sections) &&
                list(sections.arc, text) &&
                positiveInteger(sections.bars) &&
                dictionary(
                    sections.kinds,
                    (kind) => record(kind) && list(kind.layers, text)
                )
        ) &&
        optional(
            value.seeds,
            (seeds) =>
                record(seeds) &&
                validRange(seeds.energy) &&
                validRange(seeds.valence) &&
                optional(
                    seeds.keys,
                    (keys) => keys === "from-loops" || list(keys, text)
                ) &&
                optional(seeds.modes, (modes) =>
                    dictionary(modes, nonnegative)
                ) &&
                list(
                    seeds.progressions,
                    (entry) =>
                        record(entry) &&
                        list(entry.degrees, positiveInteger) &&
                        optional(entry.weight, nonnegative)
                )
        )
    );
}

function validRange(value: unknown): boolean {
    return (
        record(value) &&
        nonnegative(value.min) &&
        nonnegative(value.max) &&
        value.max >= value.min
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { validStation };
