import { isArray, isEmpty, isNumber, isObjectLike, isString } from "lodash-es";

type Check = (value: unknown) => boolean;

/**
 * Type guards for untrusted JSON, shared by every document parser. They take no
 * `this`, so they can be passed as callbacks.
 */
class Values {
    /** A nonnegative integer. */
    static isCount(this: void, value: unknown): value is number {
        return Values.isNonnegative(value) && Number.isSafeInteger(value);
    }

    static isFinite(this: void, value: unknown): value is number {
        return isNumber(value) && Number.isFinite(value);
    }

    /** An array whose entries all pass a check. */
    static isListOf(
        this: void,
        value: unknown,
        check: Check
    ): value is unknown[] {
        return isArray(value) && value.every((entry) => check(entry));
    }

    static isNonnegative(this: void, value: unknown): value is number {
        return Values.isFinite(value) && value >= 0;
    }

    /** Whether a value is one of a constant object's values. */
    static isOneOf<T extends string>(
        this: void,
        options: Readonly<Record<string, T>>,
        value: unknown
    ): value is T {
        return Object.values(options).some((option) => option === value);
    }

    /** Undefined, or a value that passes a check. */
    static isOptional(this: void, value: unknown, check: Check): boolean {
        return value === undefined || check(value);
    }

    static isPositive(this: void, value: unknown): value is number {
        return Values.isFinite(value) && value > 0;
    }

    static isPositiveInteger(this: void, value: unknown): value is number {
        return Values.isPositive(value) && Number.isSafeInteger(value);
    }

    /** An object other than an array. */
    static isRecord(
        this: void,
        value: unknown
    ): value is Record<string, unknown> {
        return isObjectLike(value) && !isArray(value);
    }

    /** A string with something other than whitespace in it. */
    static isText(this: void, value: unknown): value is string {
        return isString(value) && !isEmpty(value.trim());
    }

    /** A number from 0 to 1. */
    static isUnit(this: void, value: unknown): value is number {
        return Values.isNonnegative(value) && value <= 1;
    }
}

export { Values };
