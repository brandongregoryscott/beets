import type { Server } from "node:http";
import { ApiEvents, ApiRoutes } from "@beets/common";
import { EventSource } from "eventsource";
import { isString } from "lodash-es";
import { once } from "node:events";
import { createServer } from "node:http";
import PocketBase from "pocketbase";
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { createApp } from "../../src/app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("createApp", () => {
    beforeAll(async () => {
        vi.stubGlobal("EventSource", EventSource);
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
        vi.unstubAllGlobals();
    });

    it("maps typed failures and unexpected defects at the HTTP interface", async () => {
        const client = new PocketBase("http://127.0.0.1:1");
        const errors: unknown[] = [];
        const runtime = await createApp(client, (error) => {
            errors.push(error);
        });
        const { app, services } = runtime;
        const server = app.listen(0, "127.0.0.1");

        try {
            await new Promise<void>((resolve) =>
                server.once("listening", resolve)
            );

            const address = server.address();

            if (address === null || isString(address)) {
                throw new Error("No HTTP port");
            }

            const base = `http://127.0.0.1:${address.port}/song-stats/`;

            expect((await fetch(base + "x".repeat(101))).status).toBe(400);

            const unavailable = await fetch(base + "track");

            expect(unavailable.status).toBe(503);
            expect(await unavailable.json()).toEqual({
                error: "song stats unavailable",
            });
            expect(
                (await fetch(base + "track/like", { method: "POST" })).status
            ).toBe(503);

            const bug = new Error("unexpected internal details");

            vi.spyOn(services.songStats, "get").mockImplementationOnce(() => {
                throw bug;
            });

            const unexpected = await fetch(base + "track");

            expect(unexpected.status).toBe(500);
            expect(await unexpected.json()).toEqual({
                error: "internal server error",
            });
            expect(errors).toEqual([bug]);
        } finally {
            await runtime.stop();
            await new Promise<void>((resolve, reject) =>
                server.close((error) =>
                    error != null ? reject(error) : resolve()
                )
            );
        }
    });

    it("the production bundle composes services and serves real PocketBase data", async () => {
        // The build is a prerequisite of test:integration, ensuring runtime metadata
        // assumptions cannot pass TypeScript tests but fail in the deployed bundle.
        const built = (await import("../../dist/app.js" as string)) as {
            createApp: typeof createApp;
        };
        const runtime = await built.createApp(fixture.client, (error) => {
            throw error;
        });
        const { app } = runtime;
        const server = app.listen(0, "127.0.0.1");

        try {
            await new Promise<void>((resolve) =>
                server.once("listening", resolve)
            );

            const address = server.address();

            if (address === null || isString(address)) {
                throw new Error("No HTTP port");
            }

            const url = `http://127.0.0.1:${address.port}/song-stats/production%2Ftrack`;

            expect(
                await fetch(url).then((response) => response.json())
            ).toEqual({
                dislikes: 0,
                likes: 0,
                listens: 0,
                songId: "production/track",
            });
            expect(
                await fetch(`${url}/like`, { method: "POST" }).then(
                    (response) => response.json()
                )
            ).toEqual({
                dislikes: 0,
                likes: 1,
                listens: 0,
                songId: "production/track",
            });
        } finally {
            await runtime.stop();
            await new Promise<void>((resolve, reject) =>
                server.close((error) =>
                    error != null ? reject(error) : resolve()
                )
            );
        }
    });

    describe("production stream composition", () => {
        type Frame = { data: unknown; event: string };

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
                await vi.waitFor(() =>
                    expect(this.frames.length).toBeGreaterThan(0)
                );

                return this.frames.shift();
            }

            async open(url: string): Promise<void> {
                this.response = await fetch(url, {
                    signal: this.#abort.signal,
                });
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
                                    this.frames.push({
                                        data: JSON.parse(data),
                                        event,
                                    });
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
                server.close((error) =>
                    error != null ? reject(error) : resolve()
                );
            });
        }

        let fixture: Awaited<ReturnType<typeof startPocketBase>>;

        let runtime: Awaited<ReturnType<typeof createApp>> | undefined;

        let server: Server | undefined;

        const probes: SseProbe[] = [];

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

        it("runs the production ESM bundle's stream routes and feed lifecycle", async () => {
            type Bundle = { createApp: typeof createApp };

            const bundle = (await import(
                "../../dist/app.js" as string
            )) as Bundle;
            const { start, url } = await app(fixture.client, bundle.createApp);
            const browser = await open(url + ApiRoutes.listenerEvents("lofi"));

            expect(await browser.next()).toEqual({
                data: { count: 1, station: "lofi" },
                event: ApiEvents.Listeners,
            });
            expect((await start()).isOk).toBe(true);
        });
    });
});
