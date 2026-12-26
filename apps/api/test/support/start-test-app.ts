import type { Server } from "node:http";
import type PocketBase from "pocketbase";
import { isString } from "lodash-es";
import { once } from "node:events";
import type { ApplicationSettings } from "../../src/runtime/application-settings.js";
import { createApp } from "../../src/app.js";

type TestApp = Awaited<ReturnType<typeof startTestApp>>;

/** Serves the application on a free port; close() stops both. */
async function startTestApp(
    client: PocketBase,
    options: ApplicationSettings = {},
    factory = createApp
) {
    const runtime = await factory(client, options);
    const server = runtime.app.listen(0, "127.0.0.1");
    const url = await listeningUrl(server);

    return {
        ...runtime,
        close: async () => {
            await runtime.stop();
            await closeServer(server);
        },
        url,
    };
}

/** Stops a listening server, dropping any connections still open. */
async function closeServer(server: Server): Promise<void> {
    const closed = once(server, "close");

    server.close();
    server.closeAllConnections();
    await closed;
}

async function listeningUrl(server: Server): Promise<string> {
    await once(server, "listening");

    const address = server.address();

    if (address == null || isString(address)) {
        throw new Error("Missing HTTP port");
    }

    return `http://127.0.0.1:${address.port}`;
}

export { closeServer, listeningUrl, startTestApp };
export type { TestApp };
