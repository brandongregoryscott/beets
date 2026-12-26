import { isObject, isString } from "lodash-es";

type ApiError = {
    message: string;
    name: string;
};

type NotFoundError = {
    name: "ERROR_NOT_FOUND";
} & ApiError;

function isApiError(value: unknown): value is ApiError {
    return (
        value != null &&
        isObject(value) &&
        "name" in value &&
        isString(value.name) &&
        "message" in value &&
        isString(value.message)
    );
}

export type { ApiError, NotFoundError };
export { isApiError };
