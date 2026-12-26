import type Result from "true-myth/result";
import { HttpException } from "@nestjs/common";
import { err, ok } from "true-myth/result";
import { describe, expect, it } from "vitest";
import type { ErrorResponses } from "./controller-result.js";
import { ControllerResult } from "./controller-result.js";

type ExampleError =
    | { cause: unknown; kind: "invalid-record" }
    | { cause: unknown; kind: "unavailable" }
    | { cause: unknown; kind: "unexpected" }
    | { kind: "invalid-input"; message: string }
    | { kind: "not-found" };

const ERRORS = {
    "invalid-input": { message: "Invalid input", status: 400 },
    "not-found": { message: "Not found", status: 404 },
    unavailable: { message: "Unavailable", status: 503 },
} satisfies ErrorResponses<ExampleError>;

describe("ControllerResult", () => {
    it("returns successful values without changing their shape or identity", () => {
        const value = { id: "example", values: [1, 2] };

        expect(
            ControllerResult.unwrap(
                ok<typeof value, ExampleError>(value),
                ERRORS
            )
        ).toBe(value);
    });

    it.each<[ExampleError, number, string]>([
        [
            { kind: "invalid-input", message: "Missing Song reference" },
            400,
            "Missing Song reference",
        ],
        [{ kind: "not-found" }, 404, "Not found"],
        [
            { cause: new Error("private credentials"), kind: "unavailable" },
            503,
            "Unavailable",
        ],
    ])(
        "translates %j to a public HTTP %i response",
        (error, status, message) => {
            let thrown: unknown;

            try {
                ControllerResult.unwrap(
                    err<never, ExampleError>(error),
                    ERRORS
                );
            } catch (cause) {
                thrown = cause;
            }

            expect(thrown).toBeInstanceOf(HttpException);
            expect(thrown).toMatchObject({
                response: { error: message },
                status,
            });
        }
    );

    it.each(["unexpected", "invalid-record"] as const)(
        "keeps %s on the unexpected failure path even if its cause is an HTTP exception",
        (kind) => {
            const cause = new HttpException(
                { error: "private dependency details" },
                418
            );
            let thrown: unknown;

            try {
                ControllerResult.unwrap(
                    err<never, ExampleError>({ cause, kind }),
                    ERRORS
                );
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(Error);
            expect(thrown).not.toBeInstanceOf(HttpException);
            expect(thrown).toMatchObject({ cause });
        }
    );

    it("requires policies for every public error, including newly introduced errors", () => {
        const result = ok<string, ExampleError>("success");

        // @ts-expect-error Every expected public error needs a response policy.
        ControllerResult.unwrap(result, {});

        const extended: Result<string, { kind: "new-error" } | ExampleError> =
            ok("success");

        // @ts-expect-error Adding a public error must require updating the policy.
        ControllerResult.unwrap(extended, ERRORS);
    });
});
