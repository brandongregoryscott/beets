import type { Server } from "node:http";
import { ApiEvents, ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { once } from "node:events";
import { createServer } from "node:http";
import {
    describe,
    afterAll,
    afterEach,
    beforeAll,
    expect,
    it,
    vi,
} from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { createApp } from "../app.js";

type Frame = { data: unknown; event: string };

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

let runtime: Awaited<ReturnType<typeof createApp>> | undefined;

let server: Server | undefined;

const probes: SseProbe[] = [];

class SseProbe {
    ended = false;

    frames: Frame[] = [];

    response: globalThis.Response | undefined;

    #abort = new AbortController();

    #reading: Promise<void> | undefined;

    async close(): Promise<void> {
        this.#abort.abort();
        await this.#reading;
    }

    async next(): Promise<Frame | undefined> {
        await vi.waitFor(() => expect(this.frames.length).toBeGreaterThan(0));

        return this.frames.shift();
    }

    async open(url: string): Promise<void> {
        this.response = await fetch(url, { signal: this.#abort.signal });
        expect(this.response.status).toBe(200);

        const { body } = this.response;

        if (body == null) {
            throw new Error("Missing stream body");
        }

        const reader = body.getReader();

        this.#reading = (async () => {
            let pending = "";
            const decoder = new TextDecoder();

            try {
                while (true) {
                    const { done, value } = await reader.read();

                    if (done) {
                        return;
                    }

                    pending += decoder.decode(value, { stream: true });

                    let boundary: number;

                    while ((boundary = pending.indexOf("\n\n")) >= 0) {
                        const frame = pending.slice(0, boundary);

                        pending = pending.slice(boundary + 2);

                        const event = /^event: (.+)$/m.exec(frame)?.[1];
                        const data = /^data: (.+)$/m.exec(frame)?.[1];

                        if (event != null && data != null) {
                            this.frames.push({ data: JSON.parse(data), event });
                        }
                    }
                }
            } catch {
                // A server shutdown or local abort normally ends the stream.
            } finally {
                this.ended = true;
                reader.releaseLock();
            }
        })();
    }
}

async function listen(server: Server): Promise<string> {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address();

    if (address == null || isString(address)) {
        throw new Error("Missing server address");
    }

    return `http://127.0.0.1:${address.port}`;
}

async function closeServer(server: Server): Promise<void> {
    server.closeAllConnections();

    await new Promise<void>((resolve, reject) => {
        server.close((error) => (error != null ? reject(error) : resolve()));
    });
}

describe("StreamsController", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterEach(async () => {
        await runtime?.stop();
        await Promise.all(probes.splice(0).map((probe) => probe.close()));

        if (server != null) {
            await closeServer(server);
        }

        runtime = undefined;
        server = undefined;
    });

    afterAll(async () => fixture?.stop());

    async function open(url: string): Promise<SseProbe> {
        const probe = new SseProbe();

        probes.push(probe);
        await probe.open(url);

        return probe;
    }

    async function app(client = fixture.client, factory = createApp) {
        runtime = await factory(client, (error) => {
            throw error;
        });
        server = createServer(runtime.app);

        const url = await listen(server);

        return { ...runtime, url };
    }

    it("preserves real HTTP listener membership, station switching and shutdown", async () => {
        const { stop, url } = await app();
        const first = await open(url + ApiRoutes.listenerEvents("boombap"));

        expect(await first.next()).toEqual({
            data: { count: 1, station: "boombap" },
            event: ApiEvents.Listeners,
        });
        expect(first.response?.headers.get("content-type")).toContain(
            "text/event-stream"
        );
        expect(first.response?.headers.get("cache-control")).toBe("no-cache");
        expect(first.response?.headers.get("x-accel-buffering")).toBe("no");

        const second = await open(url + ApiRoutes.listenerEvents("boombap"));

        expect(await first.next()).toEqual({
            data: { count: 2, station: "boombap" },
            event: ApiEvents.Listeners,
        });
        expect(await second.next()).toEqual({
            data: { count: 2, station: "boombap" },
            event: ApiEvents.Listeners,
        });

        await second.close();
        expect(await first.next()).toEqual({
            data: { count: 1, station: "boombap" },
            event: ApiEvents.Listeners,
        });

        const switched = await open(url + ApiRoutes.listenerEvents("lofi"));

        expect(await switched.next()).toEqual({
            data: { count: 1, station: "lofi" },
            event: ApiEvents.Listeners,
        });

        const stats = await open(url + ApiRoutes.songStatsEvents("track/?雨"));

        expect(await stats.next()).toEqual({
            data: { songId: "track/?雨" },
            event: ApiEvents.SongStats,
        });
        expect(
            await (await fetch(url + ApiRoutes.listenerCount())).json()
        ).toEqual({ count: 2 });
        expect(
            await (await fetch(url + ApiRoutes.listenerCount("boombap"))).json()
        ).toEqual({ count: 1, station: "boombap" });

        await stop();
        await stop();
        await vi.waitFor(() =>
            expect([first, switched, stats].every((probe) => probe.ended)).toBe(
                true
            )
        );
        expect(
            await (await fetch(url + ApiRoutes.listenerCount())).json()
        ).toEqual({ count: 0 });
        expect(
            (await fetch(url + ApiRoutes.listenerEvents("boombap"))).status
        ).toBe(503);
    });

    it("rejects invalid station/Song IDs before opening an SSE response", async () => {
        const { url } = await app();

        for (const path of [
            "/listeners/events",
            "/listeners/events?station=",
            "/listeners/events?station=Bad",
            "/listeners/events?station=a&station=b",
            "/listeners/count?station=-bad",
            ApiRoutes.listenerCount("a".repeat(65)),
            ApiRoutes.listenerEvents("lofi\n"),
            ApiRoutes.songStatsEvents("😀".repeat(101)),
        ]) {
            const response = await fetch(url + path);

            expect(response.status, path).toBe(400);
            expect(response.headers.get("content-type")).toContain(
                "application/json"
            );
        }

        expect(
            await (await fetch(url + "/listeners/count?station=")).json()
        ).toEqual({ count: 0 });
    });
});
