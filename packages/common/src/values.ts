import { isEmpty, isNumber, isString } from "lodash-es";

type Check = (value: unknown) => boolean;

/** Checks for untrusted JSON, shared by every document parser. */
const Values = {
    count,
    dictionary,
    finite,
    list,
    nonnegative,
    oneOf,
    optional,
    positive,
    positiveInteger,
    record,
    text,
    unit,
};

/** A nonnegative integer. */
function count(value: unknown): value is number {
    return nonnegative(value) && Number.isSafeInteger(value);
}

function dictionary(value: unknown, check: Check): boolean {
    return record(value) && Object.values(value).every(check);
}

function finite(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value);
}

function list(value: unknown, check: Check): value is unknown[] {
    return Array.isArray(value) && value.every((entry) => check(entry));
}

function nonnegative(value: unknown): value is number {
    return finite(value) && value >= 0;
}

/** Whether a value is one of a constant object's values. */
function oneOf<T extends string>(
    options: Readonly<Record<string, T>>,
    value: unknown
): value is T {
    return Object.values(options).some((option) => option === value);
}

function optional(value: unknown, check: Check): boolean {
    return value === undefined || check(value);
}

function positive(value: unknown): value is number {
    return finite(value) && value > 0;
}

function positiveInteger(value: unknown): value is number {
    return positive(value) && Number.isSafeInteger(value);
}

function record(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

/** A string with something other than whitespace in it. */
function text(value: unknown): value is string {
    return isString(value) && !isEmpty(value.trim());
}

/** A number from 0 to 1. */
function unit(value: unknown): value is number {
    return nonnegative(value) && value <= 1;
}

export { Values };
