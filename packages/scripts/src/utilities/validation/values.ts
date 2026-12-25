import { DrumRoles } from "@beets/common";
import { isNumber, isObjectLike, isString } from "lodash-es";

function record(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
    return isString(value) && !isObjectLike(value);
}

function finite(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value);
}

function positiveInteger(value: unknown): boolean {
    return positive(value) && Number.isSafeInteger(value);
}

function count(value: unknown): boolean {
    return nonnegative(value) && Number.isSafeInteger(value);
}

function list(value: unknown, check: (entry: unknown) => boolean): boolean {
    return Array.isArray(value) && value.every(check);
}

function optional(value: unknown, check: (entry: unknown) => boolean): boolean {
    return value === undefined || check(value);
}

function dictionary(
    value: unknown,
    check: (entry: unknown) => boolean
): boolean {
    return record(value) && Object.values(value).every(check);
}

function drumRole(value: unknown): boolean {
    return Object.values(DrumRoles).some((role) => role === value);
}

function nonnegative(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value) && value >= 0;
}

function positive(value: unknown): value is number {
    return nonnegative(value) && value > 0;
}

// eslint-disable-next-line collation/export-matches-filename
export {
    count,
    dictionary,
    drumRole,
    finite,
    list,
    nonnegative,
    optional,
    positive,
    positiveInteger,
    record,
    text,
};
