import type { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";

type PocketBaseFixture = Awaited<ReturnType<typeof startPocketBase>>;

/** The environment a server needs to run against a test PocketBase. */
function serverEnvironment(fixture: PocketBaseFixture): NodeJS.ProcessEnv {
    return {
        ...process.env,
        HOST: "127.0.0.1",
        POCKETBASE_SUPERUSER_EMAIL: fixture.credentials.email,
        POCKETBASE_SUPERUSER_PASSWORD: fixture.credentials.password,
        POCKETBASE_URL: fixture.url,
        TRUST_PROXY: "false",
    };
}

/** Holds SSE connections open until close(). */
class OpenStreams {
    readonly #aborts: AbortController[] = [];

    close(): void {
        this.#aborts.splice(0).forEach((abort) => abort.abort());
    }

    /** Resolves once the stream has sent its first event. */
    async open(url: string) {
        const abort = new AbortController();

        this.#aborts.push(abort);

        const response = await fetch(url, { signal: abort.signal });
        const reader = response.body?.getReader();

        if (!response.ok || reader == null) {
            throw new Error(`Stream refused with HTTP ${response.status}`);
        }

        await reader.read();

        return reader;
    }
}

export { OpenStreams, serverEnvironment };
