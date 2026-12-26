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
            const closed = once(server, "close");

            await runtime.stop();
            server.close();
            server.closeAllConnections();
            await closed;
        },
        url,
    };
}

async function listeningUrl(server: Server): Promise<string> {
    await once(server, "listening");

    const address = server.address();

    if (address == null || isString(address)) {
        throw new Error("Missing HTTP port");
    }

    return `http://127.0.0.1:${address.port}`;
}

export { listeningUrl, startTestApp };
export type { TestApp };
