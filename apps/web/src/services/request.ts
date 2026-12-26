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

type SubscribeOptions = {
    event: string;
    onData: (data: unknown) => void;
    path: string;
};

class Request {
    static get<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "GET" });
    }

    static post<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "POST" });
    }

    static put<T = unknown>(options: RequestOptions) {
        return this.#request<T>({ ...options, method: "PUT" });
    }

    /**
     * Native EventSource reconnects automatically; each connection receives
     * fresh state. Browsers can keep a page after the user leaves it, so the
     * connection closes then and reopens if they come back. Otherwise, old
     * pages count as listeners and use up the browser's connections.
     */
    static subscribe(options: SubscribeOptions): () => void {
        const { event, onData, path } = options;
        let active = true;
        let source: EventSource | undefined;

        const receive = (message: MessageEvent<string>) => {
            if (!active) {
                return;
            }

            let data: unknown;

            try {
                data = JSON.parse(message.data);
            } catch {
                return;
            }

            onData(data);
        };

        const connect = () => {
            if (source != null) {
                return;
            }

            source = new EventSource(`${config.API_URL ?? ""}${path}`);
            source.addEventListener(event, receive);
        };

        const disconnect = () => {
            source?.removeEventListener(event, receive);
            source?.close();
            source = undefined;
        };

        connect();
        window.addEventListener("pagehide", disconnect);
        window.addEventListener("pageshow", connect);

        return () => {
            active = false;
            window.removeEventListener("pagehide", disconnect);
            window.removeEventListener("pageshow", connect);
            disconnect();
        };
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
            method: "GET" | "POST" | "PUT";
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
