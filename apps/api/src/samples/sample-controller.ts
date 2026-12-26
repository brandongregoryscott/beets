import type { Sample } from "@beets/common";
import type { Request, Response } from "express";
import type { ReadableStream } from "node:stream/web";
import { ApiRoutes } from "@beets/common";
import { Controller, Get, Header, Inject, Req, Res } from "@nestjs/common";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ErrorResponses } from "../controllers/controller-result.js";
import type {
    GetSampleAudioError,
    ListSamplesError,
} from "./sample-service.js";
import { ControllerResult } from "../controllers/controller-result.js";
import { logRequestError } from "../logger.js";
import { SampleService } from "./sample-service.js";

const LIST_SAMPLES_ERRORS = {
    "not-found": { message: "Samples unavailable", status: 503 },
    rejected: { message: "Samples unavailable", status: 503 },
    "storage-unavailable": { message: "Samples unavailable", status: 503 },
} satisfies ErrorResponses<ListSamplesError>;

const SAMPLE_AUDIO_ERRORS = {
    "invalid-sample-id": { message: "Invalid sample ID", status: 400 },
    "not-found": { message: "Sample not found", status: 404 },
    rejected: { message: "Sample audio unavailable", status: 503 },
    "storage-unavailable": { message: "Sample audio unavailable", status: 503 },
} satisfies ErrorResponses<GetSampleAudioError>;

const UPSTREAM_RESPONSE_TIMEOUT_MS = 60_000;

@Controller()
class SampleController {
    constructor(@Inject(SampleService) readonly service: SampleService) {}

    @Get(ApiRoutes.SampleAudio)
    async getAudio(
        @Req() request: Request,
        @Res() response: Response
    ): Promise<void> {
        const id = request.params.sampleId;
        const disconnect = new AbortController();
        const headerTimeout = new AbortController();
        let headerTimer: ReturnType<typeof setTimeout> | undefined;

        const cancel = () => disconnect.abort();

        response.once("close", cancel);

        try {
            const result = await this.service.getAudioUrl(
                id,
                disconnect.signal
            );

            if (disconnect.signal.aborted) {
                return;
            }

            response.set("Cache-Control", "no-store");

            const url = ControllerResult.unwrap(result, SAMPLE_AUDIO_ERRORS);
            const headers = new Headers({ "Accept-Encoding": "identity" });

            for (const name of [
                "Range",
                "If-Range",
                "If-None-Match",
                "If-Modified-Since",
            ]) {
                const value = request.get(name);

                if (value != null) {
                    headers.set(name, value);
                }
            }

            // Limits the wait for headers only; slow downloads may take longer.
            headerTimer = setTimeout(
                () =>
                    headerTimeout.abort(
                        new DOMException(
                            "Sample audio timed out",
                            "TimeoutError"
                        )
                    ),
                UPSTREAM_RESPONSE_TIMEOUT_MS
            );

            const upstream = await fetch(url, {
                headers,
                method: request.method === "HEAD" ? "HEAD" : "GET",
                signal: AbortSignal.any([
                    disconnect.signal,
                    headerTimeout.signal,
                ]),
            });

            clearTimeout(headerTimer);

            if (![200, 206, 304, 416].includes(upstream.status)) {
                await upstream.body?.cancel();
                response
                    .status(upstream.status === 404 ? 404 : 503)
                    .json({ error: "Sample audio unavailable" });

                return;
            }

            response.status(upstream.status);

            for (const name of [
                "Content-Type",
                "Content-Length",
                "Content-Range",
                "Accept-Ranges",
                "ETag",
                "Last-Modified",
                "Cache-Control",
            ]) {
                const value = upstream.headers.get(name);

                if (value != null) {
                    response.set(name, value);
                }
            }

            if (upstream.body == null || request.method === "HEAD") {
                response.end();

                return;
            }

            // Node fetch and node:stream expose distinct TS declarations for
            // the same native web stream. No bytes are buffered by this adapter.
            const body = upstream.body as unknown as ReadableStream<Uint8Array>;

            await pipeline(Readable.fromWeb(body), response);
        } catch (error) {
            if (disconnect.signal.aborted) {
                return;
            }

            if (response.headersSent) {
                response.destroy();

                return;
            }

            if (
                error instanceof TypeError ||
                (error instanceof Error &&
                    ["TimeoutError", "AbortError"].includes(error.name))
            ) {
                logRequestError(response, error);
                response
                    .status(503)
                    .json({ error: "Sample audio unavailable" });

                return;
            }

            throw error;
        } finally {
            clearTimeout(headerTimer);
            response.off("close", cancel);
        }
    }

    @Get(ApiRoutes.Samples)
    @Header("Cache-Control", "no-store")
    async list(): Promise<Sample[]> {
        return ControllerResult.unwrap(
            await this.service.list(),
            LIST_SAMPLES_ERRORS
        );
    }
}

export { SampleController };
