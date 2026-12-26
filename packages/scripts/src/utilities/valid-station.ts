import { DrumRoles, Values } from "@beets/common";
import type { StationConfig } from "../types/station.ts";

function validStation(value: unknown): value is StationConfig {
    if (
        !Values.record(value) ||
        !Values.record(value.arrangement) ||
        !Values.record(value.layers)
    ) {
        return false;
    }

    const { arrangement, layers } = value;

    const layer = (
        input: unknown,
        check: (entry: Record<string, unknown>) => boolean
    ) =>
        Values.optional(
            input,
            (entry) =>
                Values.record(entry) &&
                Values.optional(entry.volume, Values.nonnegative) &&
                Values.optional(entry.group, Values.text) &&
                check(entry)
        );

    return (
        Values.text(value.id) &&
        Values.text(value.name) &&
        Values.positive(value.bpm) &&
        Values.nonnegative(value.fadeOutDuration) &&
        Values.nonnegative(value.repitchTolerance) &&
        Values.count(arrangement.intro) &&
        Values.count(arrangement.outro) &&
        validRange(arrangement.measures) &&
        layer(
            layers.drums,
            (entry) =>
                Values.text(entry.genre) &&
                ["fill", "humanize", "swing"].every((key) =>
                    Values.optional(entry[key], Values.nonnegative)
                ) &&
                Values.optional(entry.roles, (roles) =>
                    Values.list(roles, drumRole)
                ) &&
                Values.optional(entry.subdiv, Values.text)
        ) &&
        layer(layers.chops, (entry) => Values.text(entry.genre)) &&
        layer(
            layers.bass,
            (entry) =>
                Values.list(entry.patterns, Values.text) &&
                Values.optional(entry.rootPitch, Values.text) &&
                Values.optional(entry.subdiv, Values.text)
        ) &&
        layer(layers.loops, () => true) &&
        layer(
            layers.fx,
            (entry) =>
                Values.optional(entry.onSection, Values.nonnegative) &&
                Values.optional(entry.perBar, Values.nonnegative)
        ) &&
        layer(
            layers.ambience,
            (entry) =>
                Values.nonnegative(entry.volume) &&
                Values.optional(entry.sampleIds, (ids) =>
                    Values.list(ids, Values.text)
                )
        ) &&
        Values.optional(
            value.sections,
            (sections) =>
                Values.record(sections) &&
                Values.list(sections.arc, Values.text) &&
                Values.positiveInteger(sections.bars) &&
                Values.dictionary(
                    sections.kinds,
                    (kind) =>
                        Values.record(kind) &&
                        Values.list(kind.layers, Values.text)
                )
        ) &&
        Values.optional(
            value.seeds,
            (seeds) =>
                Values.record(seeds) &&
                validRange(seeds.energy) &&
                validRange(seeds.valence) &&
                Values.optional(
                    seeds.keys,
                    (keys) =>
                        keys === "from-loops" || Values.list(keys, Values.text)
                ) &&
                Values.optional(seeds.modes, (modes) =>
                    Values.dictionary(modes, Values.nonnegative)
                ) &&
                Values.list(
                    seeds.progressions,
                    (entry) =>
                        Values.record(entry) &&
                        Values.list(entry.degrees, Values.positiveInteger) &&
                        Values.optional(entry.weight, Values.nonnegative)
                )
        )
    );
}

function drumRole(value: unknown): boolean {
    return Values.oneOf(DrumRoles, value);
}

function validRange(value: unknown): boolean {
    return (
        Values.record(value) &&
        Values.nonnegative(value.min) &&
        Values.nonnegative(value.max) &&
        value.max >= value.min
    );
}

export { validStation };
