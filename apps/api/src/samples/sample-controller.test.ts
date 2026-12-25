import { ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { once } from "node:events";
import { createServer } from "node:http";
import Task from "true-myth/task";
import { describe, afterEach, expect, it, vi } from "vitest";
import { MockSampleService } from "../../test/mocks/index.js";
import { createControllerTestApp } from "../../test/support/create-controller-test-app.js";
import { SampleController } from "./sample-controller.js";
import { SampleService } from "./sample-service.js";

describe("SampleController", () => {
    afterEach(() => vi.restoreAllMocks());

    it("streams the first chunk before the file completes and cancels upstream on browser disconnect", async () => {
        let release = () => {};

        const released = new Promise<void>((resolve) => {
            release = resolve;
        });
        let upstreamClosed = false;
        const upstream = createServer(async (_request, response) => {
            response.once("close", () => {
                upstreamClosed = true;
            });

            response.writeHead(200, { "Content-Type": "audio/mpeg" });
            response.write("first chunk");
            await released;
            response.end("last chunk");
        });

        upstream.listen(0, "127.0.0.1");
        await once(upstream, "listening");

        const address = upstream.address();

        if (address == null || isString(address)) {
            throw new Error("No upstream port");
        }

        const service = new MockSampleService();

        service.getAudioUrl.mockReturnValue(
            Task.resolve(`http://127.0.0.1:${address.port}/audio`)
        );

        const runtime = await createControllerTestApp(SampleController, [
            { provide: SampleService, useValue: service },
        ]);
        const proxy = runtime.app.listen(0, "127.0.0.1");

        await once(proxy, "listening");

        const proxyAddress = proxy.address();

        if (proxyAddress == null || isString(proxyAddress)) {
            throw new Error("No proxy port");
        }

        const browser = new AbortController();

        try {
            const response = await fetch(
                `http://127.0.0.1:${proxyAddress.port}${ApiRoutes.sampleAudio("sample000000001")}`,
                {
                    signal: AbortSignal.any([
                        browser.signal,
                        AbortSignal.timeout(2000),
                    ]),
                }
            );
            const reader = response.body?.getReader();

            expect(reader).toBeDefined();

            const first = await reader?.read();

            expect(new TextDecoder().decode(first?.value)).toBe("first chunk");
            browser.abort();

            await reader?.cancel().catch(() => {});

            await vi.waitFor(() => expect(upstreamClosed).toBe(true));
        } finally {
            browser.abort();
            release();
            await runtime.stop();
            proxy.closeAllConnections();
            upstream.closeAllConnections();
            await Promise.all(
                [proxy, upstream].map(
                    (server) =>
                        new Promise<void>((resolve, reject) =>
                            server.close((error) =>
                                error != null ? reject(error) : resolve()
                            )
                        )
                )
            );
        }
    });
});
