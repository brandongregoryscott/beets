import type { IncomingMessage, Server } from "node:http";
import { ApiEvents, ApiRoutes } from "@beets/common";
import { isString } from "lodash-es";
import { once } from "node:events";
import { createServer, request as proxyRequest } from "node:http";
import PocketBase from "pocketbase";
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
import { createApp } from "../../src/app.js";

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

describe("PocketBaseChangeFeed", () => {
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

    it("delivers committed custom and admin mutations, including both sides of a rename and deletes", async () => {
        const { services, start, url } = await app();
        const oldId = "admin-old";
        const newId = "admin-new";
        const oldWatch = await open(url + ApiRoutes.songStatsEvents(oldId));
        const newWatch = await open(url + ApiRoutes.songStatsEvents(newId));

        await oldWatch.next();
        await newWatch.next();
        expect((await start()).isOk).toBe(true);
        expect(services.feed.isReady).toBe(true);
        await oldWatch.next();
        await newWatch.next();

        const created = await fixture.client
            .collection("songStats")
            .create({ likes: 4, songId: oldId });

        expect(await oldWatch.next()).toEqual({
            data: { songId: oldId },
            event: ApiEvents.SongStats,
        });
        await newWatch.next();
        await fixture.client
            .collection("songStats")
            .update(created.id, { likes: 9, songId: newId });
        expect(await oldWatch.next()).toEqual({
            data: { songId: oldId },
            event: ApiEvents.SongStats,
        });
        expect(await newWatch.next()).toEqual({
            data: { songId: newId },
            event: ApiEvents.SongStats,
        });
        expect(
            await (await fetch(url + ApiRoutes.songStats(oldId))).json()
        ).toMatchObject({ likes: 0 });
        expect(
            await (await fetch(url + ApiRoutes.songStats(newId))).json()
        ).toMatchObject({ likes: 9 });
        await fixture.client.collection("songStats").delete(created.id);
        await oldWatch.next();
        await newWatch.next();
        expect(
            await (await fetch(url + ApiRoutes.songStats(newId))).json()
        ).toMatchObject({ likes: 0 });

        const response = await fetch(
            url + ApiRoutes.songStatsFeedback(oldId, "like"),
            { method: "POST" }
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            dislikes: 0,
            likes: 1,
            listens: 0,
            songId: oldId,
        });
        expect(await oldWatch.next()).toEqual({
            data: { songId: oldId },
            event: ApiEvents.SongStats,
        });
    });

    it("repairs missed edits on the same browser stream after a feed outage and credential refresh", async () => {
        let blocked = false;
        const upstreams = new Set<IncomingMessage>();
        const proxy = createServer((request, response) => {
            if (blocked) {
                response.writeHead(503).end();

                return;
            }

            const upstream = proxyRequest(
                fixture.url + (request.url ?? "/"),
                { headers: request.headers, method: request.method },
                (incoming) => {
                    upstreams.add(incoming);

                    incoming.on("close", () => upstreams.delete(incoming));

                    response.writeHead(
                        incoming.statusCode ?? 502,
                        incoming.headers
                    );
                    incoming.pipe(response);
                }
            );

            upstream.on("error", () => response.destroy());

            response.on("close", () => upstream.destroy());

            request.pipe(upstream);
        });
        const proxyUrl = await listen(proxy);

        try {
            const client = new PocketBase(proxyUrl, fixture.client.authStore);
            const { services, start, url } = await app(client);
            const browser = await open(
                url + ApiRoutes.songStatsEvents("recovery")
            );

            await browser.next();
            expect((await start()).isOk).toBe(true);
            await browser.next();

            const { feed } = services;

            blocked = true;
            proxy.closeAllConnections();

            for (const incoming of upstreams) {
                incoming.destroy();
            }

            await vi.waitFor(() => expect(feed.isReady).toBe(false));

            const record = await fixture.client
                .collection("songStats")
                .create({ likes: 37, songId: "recovery" });

            expect(browser.frames).toHaveLength(0);
            blocked = false;

            await vi.waitFor(() => expect(feed.isReady).toBe(true), {
                timeout: 5000,
            });
            expect(await browser.next()).toEqual({
                data: { songId: "recovery" },
                event: ApiEvents.SongStats,
            });
            expect(
                await (
                    await fetch(url + ApiRoutes.songStats("recovery"))
                ).json()
            ).toMatchObject({ likes: 37 });

            const { token } = fixture.client.authStore;
            const admin = fixture.client.authStore.record;

            fixture.client.authStore.clear();
            await vi.waitFor(() => expect(feed.isReady).toBe(false));
            fixture.client.authStore.save(token, admin);
            await vi.waitFor(() => expect(feed.isReady).toBe(true));
            await browser.next();
            await fixture.client.collection("_superusers").authRefresh();
            await vi.waitFor(() => expect(feed.isReady).toBe(true));
            await browser.next();
            await fixture.client
                .collection("songStats")
                .update(record.id, { likes: 38 });
            await browser.next();
            await fixture.restart();
            await vi.waitFor(() => expect(feed.isReady).toBe(true), {
                timeout: 5000,
            });
            await browser.next();
        } finally {
            await runtime?.stop();
            await closeServer(proxy);
        }
    });

    it.each(["offline", "anonymous"])(
        "returns a typed %s feed startup failure and cleans up",
        async (failure) => {
            const client =
                failure === "offline"
                    ? new PocketBase(
                          "http://127.0.0.1:1",
                          fixture.client.authStore
                      )
                    : new PocketBase(fixture.url);
            const { services, start, url } = await app(client);
            const browser = await open(url + ApiRoutes.listenerEvents("lofi"));

            await browser.next();

            const result = await start();

            expect(result.isErr && result.error.kind).toBe("feed-unavailable");
            expect(services.feed.isReady).toBe(false);
        }
    );
});
