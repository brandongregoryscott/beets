import type { ChildProcess } from "node:child_process";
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
import {
    OpenStreams,
    serverEnvironment,
} from "../support/server-environment.js";
import { listeningUrl } from "../support/start-test-app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

const children: ChildProcess[] = [];

const streams = new OpenStreams();

describe("API server entrypoint", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterEach(async () => {
        streams.close();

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

    async function freePort(): Promise<string> {
        const server = createServer().listen(0, "127.0.0.1");
        const { port } = new URL(await listeningUrl(server));

        server.close();
        await once(server, "close");

        return port;
    }

    async function childServer(overrides: NodeJS.ProcessEnv = {}) {
        const port = await freePort();
        const metricsPort = await freePort();
        const child = spawn(process.execPath, ["dist/server.js"], {
            cwd: resolve(import.meta.dirname, "../.."),
            env: {
                ...serverEnvironment(fixture),
                METRICS_HOST: "127.0.0.1",
                METRICS_PORT: metricsPort,
                PORT: port,
                ...overrides,
            },
            stdio: ["ignore", "pipe", "pipe"],
        });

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
            metricsUrl: `http://127.0.0.1:${metricsPort}`,
            output: () => output,
            url: `http://127.0.0.1:${port}`,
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

            const liked = await fetch(
                child.url + `/song-stats/production%2F${signal}/like`,
                { method: "POST" }
            );

            expect(await liked.json()).toEqual({
                dislikes: 0,
                likes: 1,
                listens: 0,
                songId: `production/${signal}`,
            });
            await streams.open(child.url + "/listeners/events?station=lofi");
            await streams.open(
                child.url + "/song-stats/process-shutdown/events"
            );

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
});
