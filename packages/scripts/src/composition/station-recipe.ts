import { DrumRoles, Values } from "@beets/common";
import * as Tonal from "@tonaljs/tonal";
import { isEmpty, isString } from "lodash-es";
import type { StationConfig } from "../types/index.ts";
import { ChopPatterns } from "./chop-patterns.ts";
import { DrumPatterns } from "./drum-patterns.ts";
import { PatternEngine } from "./pattern-engine.ts";
import { SeedGenerator } from "./seed-generator.ts";

/** Throws an error naming the field when a value is not usable. */
type Check = (value: unknown, path: string) => void;

const text = matches(Values.isText);

const unit = matches(Values.isUnit);

const level = matches(Values.isNonnegative);

const subdiv = matches(
    (value) => isString(value) && PatternEngine.isSubdivision(value)
);

const LAYERS = {
    ambience: fields({
        group: optional(text),
        sampleIds: optional(list(text)),
        volume: level,
    }),
    bass: fields({
        group: optional(text),
        patterns: filledList(pattern),
        rootPitch: optional(
            matches((value) => isString(value) && !Tonal.Note.get(value).empty)
        ),
        subdiv: optional(subdiv),
        volume: optional(level),
    }),
    chops: fields({
        genre: matches(
            (value) =>
                isString(value) && ChopPatterns.profileForGenre(value) != null
        ),
        group: optional(text),
        volume: optional(level),
    }),
    drums: fields({
        fill: optional(unit),
        genre: matches(
            (value) =>
                isString(value) && DrumPatterns.profileForGenre(value) != null
        ),
        humanize: optional(unit),
        roles: optional(
            filledList(matches((value) => Values.isOneOf(DrumRoles, value)))
        ),
        subdiv: optional(subdiv),
        swing: optional(unit),
        volume: optional(level),
    }),
    fx: fields({
        group: optional(text),
        onSection: optional(unit),
        perBar: optional(unit),
        volume: optional(level),
    }),
    loops: fields({ group: optional(text), volume: optional(level) }),
};

const RECIPE = fields({
    arrangement: fields({
        intro: matches(Values.isCount),
        measures: range(Values.isPositiveInteger),
        outro: matches(Values.isCount),
    }),
    bpm: matches(Values.isPositive),
    fadeOutDuration: level,
    id: text,
    layers: fields(
        Object.fromEntries(
            Object.entries(LAYERS).map(([name, check]) => [
                name,
                optional(check),
            ])
        )
    ),
    name: text,
    repitchTolerance: unit,
    sections: optional(
        fields({
            arc: filledList(text),
            bars: matches(Values.isPositiveInteger),
            kinds: dictionary(
                fields({
                    layers: list(
                        matches(
                            (value) =>
                                isString(value) && Object.hasOwn(LAYERS, value)
                        )
                    ),
                })
            ),
        })
    ),
    seeds: optional(
        fields({
            energy: range(Values.isUnit),
            keys: optional((value, path) => {
                if (value !== "from-loops") {
                    filledList(matches(SeedGenerator.isKey))(value, path);
                }
            }),
            modes: optional(
                dictionary(level, (name) => SeedGenerator.isMode(name))
            ),
            progressions: filledList(
                fields({
                    degrees: filledList(
                        matches(
                            (value) =>
                                Values.isPositiveInteger(value) && value <= 7
                        )
                    ),
                    weight: optional(level),
                })
            ),
            valence: range(Values.isUnit),
        })
    ),
});

/** A hand-written station recipe, checked before any music is generated. */
class StationRecipe {
    /** Rejects anything generation would otherwise ignore, such as a typo. */
    static parse(this: void, input: unknown): StationConfig {
        RECIPE(input, "recipe");

        const recipe = input as StationConfig;
        const { sections } = recipe;
        const missing = sections?.arc.find(
            (name) => !Object.hasOwn(sections.kinds, name)
        );

        if (missing != null) {
            throw new Error(
                `recipe.sections.arc uses undefined section "${missing}"`
            );
        }

        return recipe;
    }
}

function dictionary(
    check: Check,
    accepts: (key: string) => boolean = () => true
): Check {
    return (value, path) => {
        for (const [key, entry] of Object.entries(record(value, path))) {
            if (!accepts(key)) {
                throw new Error(`${path} has unknown name "${key}"`);
            }

            check(entry, `${path}.${key}`);
        }
    };
}

function fields(checks: Record<string, Check>): Check {
    return (value, path) => {
        const entries = record(value, path);
        const unknown = Object.keys(entries).find(
            (key) => !Object.hasOwn(checks, key)
        );

        if (unknown != null) {
            throw new Error(`${path} has unknown field "${unknown}"`);
        }

        for (const [key, check] of Object.entries(checks)) {
            check(entries[key], `${path}.${key}`);
        }
    };
}

function filledList(check: Check): Check {
    return (value, path) => {
        list(check)(value, path);

        if (isEmpty(value)) {
            throw new Error(`${path} must not be empty`);
        }
    };
}

function list(check: Check): Check {
    return (value, path) => {
        if (!Array.isArray(value)) {
            throw new Error(`${path} must be a list`);
        }

        value.forEach((entry, index) => check(entry, `${path}[${index}]`));
    };
}

function matches(accepts: (value: unknown) => boolean): Check {
    return (value, path) => {
        if (value === undefined) {
            throw new Error(`${path} is missing`);
        }

        if (!accepts(value)) {
            throw new Error(
                `${path} has unsupported value ${JSON.stringify(value)}`
            );
        }
    };
}

function optional(check: Check): Check {
    return (value, path) => {
        if (value !== undefined) {
            check(value, path);
        }
    };
}

function pattern(value: unknown, path: string): void {
    text(value, path);

    try {
        PatternEngine.expand({ pattern: value as string });
    } catch (cause) {
        throw new Error(`${path}: ${(cause as Error).message}`, { cause });
    }
}

function range(accepts: (value: unknown) => value is number): Check {
    const bounds = fields({ max: matches(accepts), min: matches(accepts) });

    return (value, path) => {
        bounds(value, path);

        const { max, min } = value as { max: number; min: number };

        if (max < min) {
            throw new Error(`${path}.max is below ${path}.min`);
        }
    };
}

function record(value: unknown, path: string): Record<string, unknown> {
    if (!Values.isRecord(value)) {
        throw new Error(`${path} must be an object`);
    }

    return value;
}

export { StationRecipe };
