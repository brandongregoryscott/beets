import type { ApiError } from "@beets/common";
import { isApiError } from "@beets/common";
import { isEmpty, isObject, isString } from "lodash-es";
import { config } from "@/config";

type RequestOptions = {
    body?: unknown;
    path: string;
    signal?: AbortSignal;
    token?: string;
};

class Request {
    static delete<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "DELETE" });
    }

    static get<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "GET" });
    }

    static post<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "POST" });
    }

    static put<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "PUT" });
    }

    static async #apiError(response: Response): Promise<ApiError> {
        let message: string | undefined;

        try {
            const body: unknown = await response.json();

            if (body != null && isObject(body) && "error" in body) {
                if (isString(body.error)) {
                    message = body.error;
                }

                if (isApiError(body.error)) {
                    // eslint-disable-next-line prefer-destructuring
                    message = body.error.message;
                }
            }
        } catch {
            // Use the status fallback for empty or non-JSON error responses.
        }

        const error = new Error(
            message ?? `Request failed (${response.status})`
        );

        error.name =
            response.status === 404 ? "ERROR_NOT_FOUND" : "ERROR_UNHANDLED";

        return error;
    }

    static async #request<T>(
        options: {
            method: "DELETE" | "GET" | "POST" | "PUT";
        } & RequestOptions
    ): Promise<T> {
        const { body, method, path, signal, token } = options;
        const headers: HeadersInit = {
            ...(body == null ? {} : { "Content-Type": "application/json" }),
            ...(isEmpty(token) ? {} : { Authorization: `Bearer ${token}` }),
        };
        const init: RequestInit = {
            ...(body == null ? {} : { body: JSON.stringify(body) }),
            method,
            signal,
        };

        if (!isEmpty(Object.keys(headers))) {
            init.headers = headers;
        }

        const response = await fetch(`${config.API_URL ?? ""}${path}`, init);

        if (!response.ok) {
            throw await this.#apiError(response);
        }

        return response.json() as Promise<T>;
    }
}

export { Request };
