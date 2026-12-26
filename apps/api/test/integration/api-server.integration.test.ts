import type { Server } from "node:http";
import { createServer, request as forward } from "node:http";
import {
    describe,
    afterAll,
    afterEach,
    beforeAll,
    expect,
    it,
    vi,
} from "vitest";
import type { RuntimeConfig } from "../../src/config/api-config.js";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { ApiConfig } from "../../src/config/api-config.js";
import { createLogger } from "../../src/logger.js";
import { ApiServer } from "../../src/runtime/api-server.js";
import {
    OpenStreams,
    serverEnvironment,
} from "../support/server-environment.js";
import { listeningUrl } from "../support/start-test-app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

const runtimes: ApiServer[] = [];

const streams = new OpenStreams();

describe("ApiServer", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterEach(async () => {
        streams.close();

        await Promise.all(runtimes.splice(0).map((runtime) => runtime.stop()));
        await fixture.resume();
    });

    afterAll(async () => fixture?.stop());

    function config(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
        const result = ApiConfig.parse(serverEnvironment(fixture));

        if (result.isErr) {
            throw new Error("Invalid test configuration");
        }

        return {
            ...result.value,
            checkIntervalMs: 100,
            metricsHost: "127.0.0.1",
            metricsPort: 0,
            port: 0,
            shutdownTimeoutMs: 1000,
            ...overrides,
        };
    }

    function create(
        overrides: Partial<RuntimeConfig> = {},
        write: (line: string) => void = () => {}
    ) {
        const runtime = new ApiServer(
            config(overrides),
            createLogger("beets-api", { write })
        );

        runtimes.push(runtime);

        return runtime;
    }

    async function start(overrides: Partial<RuntimeConfig> = {}) {
        const logs: string[] = [];
        const runtime = create(overrides, (line) => {
            logs.push(line);
        });

        const result = await runtime.start();

        if (result.isErr) {
            throw new Error(`Server did not start: ${result.error.kind}`, {
                cause: result.error,
            });
        }

        return {
            logs,
            metricsUrl: `http://127.0.0.1:${result.value.metrics.port}`,
            runtime,
            url: `http://127.0.0.1:${result.value.port}`,
        };
    }

    async function closeHttp(server: Server) {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    it("serves liveness, readiness and CORS, limiting only feedback POSTs across routes", async () => {
        const { runtime, url } = await start();

        expect(await (await fetch(url + "/health")).json()).toEqual({
            ok: true,
        });

        const ready = await fetch(url + "/ready");

        expect(ready.status).toBe(200);
        expect(ready.headers.get("cache-control")).toBe("no-store");

        const preflight = await fetch(url + "/song-stats/runtime/like", {
            headers: {
                "Access-Control-Request-Headers": "content-type",
                "Access-Control-Request-Method": "POST",
                Origin: "https://frontend.example",
            },
            method: "OPTIONS",
        });

        expect(preflight.status).toBe(204);
        expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
        expect(preflight.headers.get("access-control-allow-methods")).toContain(
            "POST"
        );

        const browser = await streams.open(
            url + "/listeners/events?station=lofi"
        );

        await streams.open(url + "/song-stats/runtime/events");

        for (let index = 0; index < 5; index++) {
            expect((await fetch(url + "/song-stats/runtime")).status).toBe(200);
        }

        expect(
            (await fetch(url + "/song-stats/runtime/like", { method: "POST" }))
                .status
        ).toBe(200);
        expect(
            (await fetch(url + "/song-stats/other/listen", { method: "POST" }))
                .status
        ).toBe(200);

        const blocked = await fetch(url + "/song-stats/runtime/dislike", {
            method: "POST",
        });

        expect(blocked.status).toBe(429);
        expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
        expect((await fetch(url + "/song-stats/runtime")).status).toBe(200);
        await runtime.stop();
        await expect(browser.read()).rejects.toBeDefined();
        expect(runtime.isReady).toBe(false);
    });

    it("adopts a persisted feedback limit", async () => {
        const original = await fixture.client.settings.getAll();

        try {
            await fixture.client.settings.update({
                rateLimits: {
                    enabled: true,
                    rules: [
                        {
                            audience: "",
                            duration: 120,
                            label: "POST /song-stats/",
                            maxRequests: 3,
                        },
                    ],
                },
            });

            const adopted = await start();

            for (let index = 0; index < 3; index++) {
                expect(
                    (
                        await fetch(
                            adopted.url + "/song-stats/adopt-policy/like",
                            {
                                method: "POST",
                            }
                        )
                    ).status
                ).toBe(200);
            }

            expect(
                (
                    await fetch(
                        adopted.url + "/song-stats/adopt-policy/listen",
                        {
                            method: "POST",
                        }
                    )
                ).status
            ).toBe(429);
        } finally {
            await fixture.client.settings.update({
                rateLimits: original.rateLimits,
            });
        }
    });

    it("ignores forged forwarded headers by default", async () => {
        const { url } = await start();

        for (let index = 0; index < 3; index++) {
            const response = await fetch(
                url + "/song-stats/proxy-default/like",
                {
                    headers: { "X-Forwarded-For": `198.51.100.${index}` },
                    method: "POST",
                }
            );

            expect(response.status).toBe(index < 2 ? 200 : 429);
        }
    });

    it("uses the nearest untrusted proxy address and isolates separate clients", async () => {
        const parsed = ApiConfig.parse({
            ...serverEnvironment(fixture),
            TRUST_PROXY: "loopback",
        });

        if (parsed.isErr) {
            throw new Error("Invalid proxy configuration");
        }

        const { url } = await start({ trustProxy: parsed.value.trustProxy });

        for (let index = 0; index < 3; index++) {
            const response = await fetch(
                url + "/song-stats/trusted-proxy/like",
                {
                    headers: {
                        "X-Forwarded-For": `203.0.113.${index}, 198.51.100.20`,
                    },
                    method: "POST",
                }
            );

            expect(response.status).toBe(index < 2 ? 200 : 429);
        }

        expect(
            (
                await fetch(url + "/song-stats/trusted-proxy/like", {
                    headers: { "X-Forwarded-For": "198.51.100.21" },
                    method: "POST",
                })
            ).status
        ).toBe(200);
    });

    it("degrades readiness during a PocketBase outage and recovers on the same server", async () => {
        const { runtime, url } = await start();

        await streams.open(url + "/song-stats/recovered-server/events");
        await fixture.pause();

        await vi.waitFor(async () =>
            expect((await fetch(url + "/ready")).status).toBe(503)
        );
        expect(runtime.isReady).toBe(false);
        expect((await fetch(url + "/health")).status).toBe(200);
        expect(
            (
                await fetch(url + "/song-stats/recovered-server/like", {
                    method: "POST",
                })
            ).status
        ).toBe(503);
        await fixture.resume();

        await vi.waitFor(
            async () => expect((await fetch(url + "/ready")).status).toBe(200),
            { timeout: 5000 }
        );
        expect(
            await (await fetch(url + "/song-stats/recovered-server")).json()
        ).toMatchObject({ likes: 0 });
        expect(
            (
                await fetch(url + "/song-stats/recovered-server/like", {
                    method: "POST",
                })
            ).status
        ).toBe(200);
        expect(
            await (await fetch(url + "/song-stats/recovered-server")).json()
        ).toMatchObject({ likes: 1 });
    });

    it("refreshes credentials while idle before the original token expires", async () => {
        const original = await fixture.client.collections.getOne("_superusers");

        try {
            await fixture.client.collections.update("_superusers", {
                authToken: { duration: 10 },
            });

            const { logs, runtime, url } = await start({
                refreshMarginSeconds: 9,
            });
            const initial = runtime.client.authStore.token;
            const payload = JSON.parse(
                Buffer.from(initial.split(".")[1], "base64url").toString()
            ) as { exp: number };

            await vi.waitFor(
                () => expect(runtime.client.authStore.token).not.toBe(initial),
                { timeout: 5000 }
            );
            await vi.waitFor(
                () => expect(Date.now()).toBeGreaterThan(payload.exp * 1000),
                { timeout: 12000 }
            );
            await vi.waitFor(async () =>
                expect((await fetch(url + "/ready")).status).toBe(200)
            );
            expect(logs.join("")).not.toContain(fixture.credentials.password);
            expect(
                (
                    await fetch(url + "/song-stats/refreshed-token/like", {
                        method: "POST",
                    })
                ).status
            ).toBe(200);
        } finally {
            await fixture.client.collections.update("_superusers", {
                authToken: original.authToken,
            });
        }
    });

    it("fails startup against an incompatible schema without serving traffic", async () => {
        const separate = await startPocketBase(false);

        try {
            const runtime = create({ pocketbaseUrl: separate.url });

            const result = await runtime.start();

            expect(result.isErr).toBe(true);
            expect(runtime.isReady).toBe(false);
        } finally {
            await separate.stop();
        }
    });

    it("bounds stalled startup and releases its pending dependency requests", async () => {
        const hanging = createServer(() => {});

        hanging.listen(0, "127.0.0.1");

        const hangingUrl = await listeningUrl(hanging);

        try {
            const runtime = create({
                pocketbaseUrl: hangingUrl,
                requestTimeoutMs: 1000,
                startupTimeoutMs: 100,
            });

            const result = await runtime.start();

            expect(result.isErr && result.error.kind).toBe("startup-failed");
            expect(runtime.isReady).toBe(false);
        } finally {
            await closeHttp(hanging);
        }
    });

    async function interceptWrites(mode: "drop" | "wait") {
        let count = 0;

        let committed = () => {};

        let release = () => {};

        const saved = new Promise<void>((resolve) => {
            committed = resolve;
        });
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const proxy = createServer((request, response) => {
            const upstream = forward(
                fixture.url + (request.url ?? "/"),
                { headers: request.headers, method: request.method },
                (incoming) => {
                    if (!(request.url ?? "").startsWith("/api/batch")) {
                        response.writeHead(
                            incoming.statusCode ?? 502,
                            incoming.headers
                        );
                        incoming.pipe(response);

                        return;
                    }

                    count++;

                    const chunks: Buffer[] = [];

                    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));

                    incoming.on("end", () => {
                        committed();

                        if (mode === "drop") {
                            response.destroy();

                            return;
                        }

                        void gate.then(() => {
                            response.writeHead(
                                incoming.statusCode ?? 502,
                                incoming.headers
                            );
                            response.end(Buffer.concat(chunks));
                        });
                    });
                }
            );

            upstream.on("error", () => response.destroy());

            response.on("close", () => upstream.destroy());

            request.pipe(upstream);
        });

        proxy.listen(0, "127.0.0.1");

        const url = await listeningUrl(proxy);

        return {
            close: () => closeHttp(proxy),
            committed: saved,
            count: () => count,
            release,
            url,
        };
    }

    it("does not replay a committed increment when its PocketBase response is lost", async () => {
        const proxy = await interceptWrites("drop");

        try {
            const { runtime, url } = await start({ pocketbaseUrl: proxy.url });

            const response = await fetch(
                url + "/song-stats/lost-response/like",
                {
                    method: "POST",
                }
            );

            expect(response.status).toBe(503);
            expect(await response.json()).toEqual({
                error: "song stats write outcome unknown",
            });
            expect(proxy.count()).toBe(1);

            const records = await fixture.client
                .collection("songStats")
                .getFullList({ filter: 'songId="lost-response"' });

            expect(records).toMatchObject([{ likes: 1 }]);
            await runtime.stop();
        } finally {
            await proxy.close();
        }
    });

    it("drains a confirmed in-flight write, then closes both listeners", async () => {
        const proxy = await interceptWrites("wait");

        try {
            const { logs, metricsUrl, runtime, url } = await start({
                pocketbaseUrl: proxy.url,
            });
            const written = fetch(url + "/song-stats/drain-write/like", {
                method: "POST",
            }).then((response) => response.status);

            await proxy.committed;

            const stopped = runtime.stop();

            expect(runtime.isReady).toBe(false);
            proxy.release();

            expect(await written).toBe(200);
            await stopped;
            expect(logs.join("")).not.toContain('"event":"shutdown-deadline"');
            expect(proxy.count()).toBe(1);
            await expect(fetch(url + "/health")).rejects.toThrow();
            await expect(fetch(metricsUrl + "/metrics")).rejects.toThrow();
        } finally {
            proxy.release();
            await proxy.close();
        }
    });

    it("bounds shutdown when a committed write's response remains stalled", async () => {
        const proxy = await interceptWrites("wait");

        try {
            const { logs, runtime, url } = await start({
                pocketbaseUrl: proxy.url,
                requestTimeoutMs: 1000,
                shutdownTimeoutMs: 100,
            });
            const written = fetch(url + "/song-stats/stalled-write/like", {
                method: "POST",
            }).catch(() => undefined);

            await proxy.committed;

            await runtime.stop();

            expect(await written).toBeUndefined();
            expect(logs.join("")).toContain('"event":"shutdown-deadline"');
            expect(proxy.count()).toBe(1);
        } finally {
            proxy.release();
            await proxy.close();
        }
    });

    it("cancels an in-flight startup without later opening a listener", async () => {
        const hanging = createServer(() => {});

        hanging.listen(0, "127.0.0.1");

        const hangingUrl = await listeningUrl(hanging);

        try {
            const logs: string[] = [];
            const runtime = create({ pocketbaseUrl: hangingUrl }, (line) => {
                logs.push(line);
            });

            const starting = runtime.start();

            await runtime.stop();

            const result = await starting;

            expect(result.isErr).toBe(true);
            expect(runtime.isReady).toBe(false);
            expect(logs.join("")).not.toContain('"event":"listening"');
            expect((await runtime.start()).isErr).toBe(true);
        } finally {
            await closeHttp(hanging);
        }
    });

    it("reauthenticates after server-side rejection of a locally unexpired token", async () => {
        const { runtime, url } = await start();
        const [header, payload] = runtime.client.authStore.token.split(".");

        runtime.client.authStore.save(
            `${header}.${payload}.invalid-signature`,
            runtime.client.authStore.record
        );
        expect(runtime.isReady).toBe(false);

        await vi.waitFor(
            async () => expect((await fetch(url + "/ready")).status).toBe(200),
            { timeout: 5000 }
        );

        expect(
            (
                await fetch(url + "/song-stats/reauthenticated/like", {
                    method: "POST",
                })
            ).status
        ).toBe(200);
    });

    it.each(["port", "metricsPort"] as const)(
        "cleans up the application when %s is already occupied",
        async (option) => {
            const occupied = createServer();

            occupied.listen(0, "127.0.0.1");

            const { port } = new URL(await listeningUrl(occupied));

            try {
                const runtime = create({ [option]: Number(port) });

                const result = await runtime.start();

                expect(result.isErr && result.error.kind).toBe(
                    "startup-failed"
                );
                expect(runtime.isReady).toBe(false);
                await runtime.stop();
            } finally {
                await closeHttp(occupied);
            }
        }
    );

    it("fails startup when transactional batch writes are disabled", async () => {
        const original = await fixture.client.settings.getAll();

        try {
            await fixture.client.settings.update({ batch: { enabled: false } });

            const runtime = create();

            const result = await runtime.start();

            expect(result.isErr && result.error.kind).toBe("batch-disabled");
            expect(runtime.isReady).toBe(false);
        } finally {
            await fixture.client.settings.update({ batch: original.batch });
        }
    });

    it("serves request metrics only on the private listener", async () => {
        const { metricsUrl, url } = await start();

        await fetch(url + "/song-stats/private-metrics-track");

        const response = await fetch(metricsUrl + "/metrics");
        const text = await response.text();

        expect((await fetch(url + "/metrics")).status).toBe(404);
        expect(response.status).toBe(200);
        expect(text).toContain('route="/song-stats/:songId",status_code="200"');
        expect(text).not.toContain("private-metrics-track");
    });
});
