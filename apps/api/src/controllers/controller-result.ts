import type Result from "true-myth/result";
import { HttpException } from "@nestjs/common";

type RequestError = { cause?: unknown; kind: string; message?: string };

type ErrorResponse = { message: string; status: number };

type ErrorResponses<ErrorType extends RequestError> = {
    [
        Kind in Exclude<ErrorType["kind"], "invalid-record" | "unexpected">
    ]: ErrorResponse;
};

/** Translate domain results at the controller, leaving services independent of Nest. */
class ControllerResult {
    static unwrap<Value, ErrorType extends RequestError>(
        result: Result<Value, ErrorType>,
        messages: ErrorResponses<NoInfer<ErrorType>>
    ): Value {
        if (result.isOk) {
            return result.value;
        }

        const { error } = result;

        if (error.kind !== "unexpected" && error.kind !== "invalid-record") {
            const mapped = (messages as Partial<Record<string, ErrorResponse>>)[
                error.kind
            ];

            if (mapped != null) {
                throw new HttpException(
                    { error: error.message ?? mapped.message },
                    mapped.status
                );
            }
        }

        // Do not let a dependency's HttpException bypass the sanitized 500 path.
        throw new Error("Unhandled request error", {
            cause: error.cause ?? error,
        });
    }
}

export { ControllerResult };
export type { ErrorResponses };
