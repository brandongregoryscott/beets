import type { PreparedSample } from "@beets/common";
import { DrumRoles, FitStrategies, SampleTypes, Values } from "@beets/common";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { format, resolveConfig } from "prettier";
import type { SourceFile } from "./source-tree.ts";

type SampleLibrary = Record<string, PreparedSample>;

/** Editable Prep inputs keyed by sample id; identity and duration remain derived. */
type SampleOverride = Partial<
    Pick<
        PreparedSample,
        | "bank"
        | "bars"
        | "fitStrategy"
        | "gain"
        | "group"
        | "key"
        | "mode"
        | "pitch"
        | "role"
        | "slices"
        | "tags"
        | "type"
    >
>;

type SampleOverrides = Record<string, SampleOverride>;

class Library {
    /** Annotate editable metadata; render-derived identity and timing stay intact. */
    static annotate(
        sample: PreparedSample,
        override: SampleOverride
    ): PreparedSample {
        const { pitch, slices, tags } = override;

        if (
            slices != null &&
            slices.some((offset) => offset >= sample.duration)
        ) {
            throw new Error(`${sample.id}: slice lies outside rendered audio`);
        }

        return {
            ...sample,
            ...(pitch === undefined ? {} : { pitch }),
            ...(slices === undefined ? {} : { slices }),
            ...(tags === undefined ? {} : { tags }),
        };
    }

    static async readOverrides(path: string): Promise<SampleOverrides> {
        let parsed: unknown;

        try {
            parsed = JSON.parse(await readFile(path, "utf8"));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                return {};
            }

            throw error;
        }

        if (!Values.isRecord(parsed)) {
            throw new Error("Sample overrides must be an object");
        }

        const result: SampleOverrides = {};

        for (const [id, input] of Object.entries(parsed)) {
            validateOverride(id, input);
            result[id] = input;
        }

        return result;
    }

    /** Resolve folder facts once, before classification, rendering and variants. */
    static resolveSource(
        file: SourceFile,
        override: SampleOverride
    ): SourceFile {
        const resolved = { ...file, type: override.type ?? file.type };

        for (const field of ["bank", "group", "role"] as const) {
            if (override[field] != null) {
                Object.assign(resolved, { [field]: override[field] });
            }
        }

        if (resolved.type !== "one-shot") {
            delete resolved.role;
        }

        return resolved;
    }

    /** Sorted by id, so diffs stay readable. */
    static async write(path: string, library: SampleLibrary): Promise<void> {
        const sorted = Object.fromEntries(
            // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
            Object.entries(library).sort(([left], [right]) =>
                left.localeCompare(right)
            )
        );

        const config = await resolveConfig(path);
        const formatted = await format(JSON.stringify(sorted), {
            ...config,
            filepath: path,
        });

        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, formatted, "utf8");
    }
}

function validateOverride(
    id: string,
    input: unknown
): asserts input is SampleOverride {
    if (!Values.isRecord(input)) {
        throw new Error(`${id}: override must be an object`);
    }

    for (const [field, value] of Object.entries(input)) {
        let valid = false;

        switch (field) {
            case "bank":
            case "group":
                valid = Values.isText(value);
                break;
            case "bars":
                valid = value === null || Values.isPositiveInteger(value);
                break;
            case "fitStrategy":
                valid = Values.isOneOf(FitStrategies, value);
                break;
            case "gain":
                valid = Values.isFinite(value);
                break;
            case "key":
            case "mode":
            case "pitch":
                valid = value === null || Values.isText(value);
                break;
            case "role":
                valid = Values.isOneOf(DrumRoles, value);
                break;
            case "slices":
                valid =
                    Array.isArray(value) &&
                    value.every(
                        (offset, index) =>
                            Values.isNonnegative(offset) &&
                            (index === 0 || offset > value[index - 1])
                    );
                break;
            case "tags":
                valid = Values.isListOf(value, Values.isText);
                break;
            case "type":
                valid = Values.isOneOf(SampleTypes, value);
                break;
            default:
                throw new Error(`${id}: unsupported override field ${field}`);
        }

        if (!valid) {
            throw new Error(`${id}: invalid override ${field}`);
        }
    }
}

export { Library };
export type { SampleLibrary, SampleOverride };
