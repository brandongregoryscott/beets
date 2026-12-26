import type { ChildProcess } from "node:child_process";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import PocketBase from "pocketbase";

const defaultCredentials = {
    email: "integration@example.com",
    password: "disposable-test-password-12345",
};
const root = resolve(import.meta.dirname, "../..");

async function freePort(): Promise<number> {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (address === null || typeof address === "string") {
        throw new Error("No test port allocated");
    }
    await new Promise<void>((resolve, reject) =>
        server.close((error) => (error != null ? reject(error) : resolve()))
    );
    return address.port;
}

async function startPocketBase(migrations = true) {
    const { email, password } = defaultCredentials;
    const configured = process.env.POCKETBASE_BINARY;
    const binary =
        configured == null || configured.length === 0
            ? resolve(root, "pocketbase/bin/pocketbase")
            : configured;
    if (!existsSync(binary)) {
        throw new Error(
            "Set POCKETBASE_BINARY to the stock PocketBase 0.36.7 executable or install it at pocketbase/bin/pocketbase"
        );
    }
    const version = execFileSync(binary, ["--version"], { encoding: "utf8" });
    if (!version.includes("0.36.7")) {
        throw new Error(
            `Integration tests require PocketBase 0.36.7, got ${version.trim()}`
        );
    }
    const directory = await mkdtemp(
        resolve(tmpdir(), "beets-pocketbase-test-")
    );
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const common = [`--dir=${directory}`, "--automigrate=false"];
    const migrationArgs = (enabled: boolean) => [
        `--migrationsDir=${enabled ? resolve(root, "pocketbase/migrations") : resolve(directory, "empty-migrations")}`,
    ];
    try {
        execFileSync(
            binary,
            [
                "superuser",
                "upsert",
                email,
                password,
                ...common,
                ...migrationArgs(migrations),
            ],
            { stdio: "pipe" }
        );
    } catch (error) {
        await rm(directory, { force: true, recursive: true });
        throw error;
    }
    let child: ChildProcess | undefined;
    let output = "";
    const client = new PocketBase(url);
    client.autoCancellation(false);
    async function boot(applyMigrations: boolean) {
        child = spawn(
            binary,
            [
                "serve",
                `--http=127.0.0.1:${port}`,
                ...common,
                ...migrationArgs(applyMigrations),
            ],
            { stdio: ["ignore", "pipe", "pipe"] }
        );
        child.stdout?.on("data", (data: Buffer) => {
            output = (output + data.toString()).slice(-8000);
        });
        child.stderr?.on("data", (data: Buffer) => {
            output = (output + data.toString()).slice(-8000);
        });
        const deadline = Date.now() + 10_000;
        while (Date.now() < deadline) {
            if (child.exitCode !== null) {
                throw new Error(`PocketBase exited: ${output}`);
            }
            try {
                await client.health.check({ requestKey: null });
                return;
            } catch {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
        }
        throw new Error(`PocketBase failed to start: ${output}`);
    }
    async function shutdown() {
        if (
            child != null &&
            child.exitCode === null &&
            child.signalCode === null
        ) {
            const exited = once(child, "exit");
            child.kill("SIGTERM");
            await exited;
        }
    }
    try {
        await boot(migrations);
        await client
            .collection("_superusers")
            .authWithPassword(email, password);
    } catch (error) {
        await shutdown();
        await rm(directory, { force: true, recursive: true });
        throw error;
    }
    return {
        client,
        credentials: { email, password },
        directory,
        pause: shutdown,
        async restart(applyMigrations = true) {
            await shutdown();
            await boot(applyMigrations);
        },
        async resume() {
            if (
                child == null ||
                child.exitCode !== null ||
                child.signalCode !== null
            ) {
                await boot(migrations);
            }
        },
        async stop() {
            await client.realtime.unsubscribe();
            await shutdown();
            await rm(directory, { force: true, recursive: true });
        },
        url,
    };
}

export { startPocketBase };
