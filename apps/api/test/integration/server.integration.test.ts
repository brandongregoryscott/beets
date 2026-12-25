import type { ChildProcess } from "node:child_process";
import type { Server } from "node:http";
import { isString } from "lodash-es";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { resolve } from "node:path";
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

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

const children: ChildProcess[] = [];

const aborts: AbortController[] = [];

describe("API server entrypoint", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterEach(async () => {
        aborts.splice(0).forEach((abort) => abort.abort());

        for (const child of children.splice(0)) {
            if (child.exitCode == null && child.signalCode == null) {
                const exited = once(child, "exit");

                child.kill("SIGKILL");
                await exited;
            }
        }

        await fixture.resume();
    });

    afterAll(async () => fixture?.stop());

    function environment(): NodeJS.ProcessEnv {
        return {
            ...process.env,
            HOST: "127.0.0.1",
            POCKETBASE_SUPERUSER_EMAIL: fixture.credentials.email,
            POCKETBASE_SUPERUSER_PASSWORD: fixture.credentials.password,
            POCKETBASE_URL: fixture.url,
            TRUST_PROXY: "false",
        };
    }

    async function stream(url: string) {
        const abort = new AbortController();

        aborts.push(abort);

        const response = await fetch(url, { signal: abort.signal });

        expect(response.status).toBe(200);

        const reader = response.body?.getReader();

        await reader?.read();

        return { abort, reader };
    }

    async function closeHttp(server: Server) {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    async function childServer(
        overrides: NodeJS.ProcessEnv = {},
        source = false
    ) {
        const reserved = createServer();

        reserved.listen(0, "127.0.0.1");
        await once(reserved, "listening");

        const address = reserved.address();

        if (address == null || isString(address)) {
            throw new Error("Missing reserved port");
        }

        await closeHttp(reserved);

        const metricsReserved = createServer();

        metricsReserved.listen(0, "127.0.0.1");
        await once(metricsReserved, "listening");

        const metricsAddress = metricsReserved.address();

        if (metricsAddress == null || isString(metricsAddress)) {
            throw new Error("Missing reserved metrics port");
        }

        await closeHttp(metricsReserved);

        const child = spawn(
            process.execPath,
            source ? ["--import", "tsx", "src/server.ts"] : ["dist/server.js"],
            {
                cwd: resolve(import.meta.dirname, "../.."),
                env: {
                    ...environment(),
                    METRICS_HOST: "127.0.0.1",
                    METRICS_PORT: String(metricsAddress.port),
                    PORT: String(address.port),
                    ...overrides,
                },
                stdio: ["ignore", "pipe", "pipe"],
            }
        );

        children.push(child);

        let output = "";

        child.stdout?.on("data", (chunk: Buffer) => {
            output += chunk.toString();
        });

        child.stderr?.on("data", (chunk: Buffer) => {
            output += chunk.toString();
        });

        const exited = once(child, "exit");

        return {
            child,
            exited,
            metricsUrl: `http://127.0.0.1:${metricsAddress.port}`,
            output: () => output,
            url: `http://127.0.0.1:${address.port}`,
        };
    }

    it.each(["SIGTERM", "SIGINT"] as const)(
        "exits the production process cleanly on %s with open SSE connections",
        async (signal) => {
            const child = await childServer();

            await vi.waitFor(
                () => expect(child.output()).toContain('"event":"listening"'),
                { timeout: 8000 }
            );

            const metrics = await fetch(child.metricsUrl + "/metrics");

            expect(metrics.status).toBe(200);
            expect(await metrics.text()).toContain(
                "process_resident_memory_bytes"
            );
            await stream(child.url + "/listeners/events?station=lofi");
            await stream(child.url + "/song-stats/process-shutdown/events");

            child.child.kill(signal);

            const [code, exitSignal] = await child.exited;

            expect(code, child.output()).toBe(0);
            expect(exitSignal).toBeNull();
            expect(child.output()).not.toContain("forced-exit");
            expect(child.output()).not.toContain(fixture.credentials.password);
        }
    );

    it.each(["config", "credentials"])(
        "exits unsuccessfully on invalid %s without logging secrets",
        async (failure) => {
            const secret = "invalid-password-never-log-this";
            const child = await childServer({
                POCKETBASE_SUPERUSER_PASSWORD:
                    failure === "config" ? "" : secret,
            });

            const [code] = await child.exited;

            expect(code, child.output()).toBe(1);
            expect(child.output()).not.toContain('"event":"listening"');
            expect(child.output()).not.toContain(secret);
            expect(child.output()).toContain(
                failure === "config" ? "invalid-config" : "startup-failed"
            );
        }
    );

    it("starts the source entrypoint through the development TypeScript runner", async () => {
        const child = await childServer({}, true);

        await vi.waitFor(
            () => expect(child.output()).toContain('"event":"listening"'),
            { timeout: 8000 }
        );
        expect((await fetch(child.url + "/ready")).status).toBe(200);

        child.child.kill("SIGTERM");

        const [code] = await child.exited;

        expect(code, child.output()).toBe(0);
    });
});
