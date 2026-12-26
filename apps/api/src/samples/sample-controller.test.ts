import type { Server } from "node:http";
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
    const cleanups: (() => Promise<void> | void)[] = [];

    afterEach(async () => {
        vi.useRealTimers();
        vi.restoreAllMocks();

        for (const cleanup of cleanups.splice(0).reverse()) {
            await cleanup();
        }
    });

    async function listen(server: Server) {
        await once(server, "listening");

        cleanups.push(async () => {
            const closed = once(server, "close");

            server.close();
            server.closeAllConnections();
            await closed;
        });

        const address = server.address();

        if (address == null || isString(address)) {
            throw new Error("No server port");
        }

        return `http://127.0.0.1:${address.port}`;
    }

    /** Proxies a file whose last chunk waits for release. */
    async function startSlowDownload() {
        let release = () => {};

        const released = new Promise<void>((resolve) => {
            release = resolve;
        });
        const onUpstreamClose = vi.fn();
        const upstreamUrl = await listen(
            createServer(async (_request, response) => {
                response.once("close", onUpstreamClose);
                response.writeHead(200, { "Content-Type": "audio/mpeg" });
                response.write("first chunk");
                await released;
                response.end("last chunk");
            }).listen(0, "127.0.0.1")
        );
        const service = new MockSampleService();

        service.getAudioUrl.mockReturnValue(
            Task.resolve(`${upstreamUrl}/audio`)
        );

        const runtime = await createControllerTestApp(SampleController, [
            { provide: SampleService, useValue: service },
        ]);

        cleanups.push(() => runtime.stop());

        const proxyUrl = await listen(runtime.app.listen(0, "127.0.0.1"));

        return {
            onUpstreamClose,
            release,
            url: proxyUrl + ApiRoutes.sampleAudio("sample000000001"),
        };
    }

    it("streams the first chunk before the file completes and cancels upstream on browser disconnect", async () => {
        const { onUpstreamClose, url } = await startSlowDownload();
        const browser = new AbortController();
        const response = await fetch(url, { signal: browser.signal });
        const reader = response.body?.getReader();
        const first = await reader?.read();

        expect(new TextDecoder().decode(first?.value)).toBe("first chunk");
        browser.abort();

        await reader?.cancel().catch(() => {});

        await vi.waitFor(() => expect(onUpstreamClose).toHaveBeenCalled());
    });

    it("lets a download outlast the upstream response timeout", async () => {
        const { release, url } = await startSlowDownload();

        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

        const response = await fetch(url);
        const body = response.text();

        vi.advanceTimersByTime(120_000);
        release();

        await expect(body).resolves.toBe("first chunklast chunk");
    });
});
