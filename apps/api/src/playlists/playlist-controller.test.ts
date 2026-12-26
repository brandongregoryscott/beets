import { ApiRoutes } from "@beets/common";
import { PlaylistFactory } from "@beets/common/testing";
import { isString } from "lodash-es";
import { once } from "node:events";
import Task from "true-myth/task";
import { describe, expect, it } from "vitest";
import { MockPlaylistStore, MockSongStore } from "../../test/mocks/index.js";
import { createControllerTestApp } from "../../test/support/create-controller-test-app.js";
import { PlaylistController } from "./playlist-controller.js";
import { PlaylistService } from "./playlist-service.js";

describe("PlaylistController", () => {
    it("uses Playlist-specific messages for rejected reads and writes", async () => {
        const store = new MockPlaylistStore();

        store.list.mockReturnValue(
            Task.reject({ cause: new Error("private query"), kind: "rejected" })
        );
        store.upsert.mockReturnValue(
            Task.reject({
                cause: new Error("private constraint"),
                kind: "rejected",
            })
        );

        const runtime = await createControllerTestApp(
            PlaylistController,
            [
                {
                    provide: PlaylistService,
                    useValue: new PlaylistService(store, new MockSongStore()),
                },
            ],
            { songWriteToken: "authoring-token" }
        );
        const server = runtime.app.listen(0, "127.0.0.1");

        try {
            await once(server, "listening");

            const address = server.address();

            if (address == null || isString(address)) {
                throw new Error("Missing controller test port");
            }

            const origin = `http://127.0.0.1:${address.port}`;
            const read = await fetch(origin + ApiRoutes.Playlists);

            expect(read.status).toBe(400);
            expect(read.headers.get("Cache-Control")).toBe("no-store");
            expect(await read.json()).toEqual({
                error: "Could not read Playlists.",
            });

            const playlist = PlaylistFactory.build();
            const write = await fetch(
                origin + ApiRoutes.savePlaylist(playlist.id),
                {
                    body: JSON.stringify(playlist),
                    headers: {
                        Authorization: "Bearer authoring-token",
                        "Content-Type": "application/json",
                    },
                    method: "PUT",
                }
            );

            expect(write.status).toBe(400);
            expect(write.headers.get("Cache-Control")).toBe("no-store");
            expect(await write.json()).toEqual({
                error: "Could not create or update Playlist. Check Song references.",
            });
        } finally {
            await runtime.stop();
            server.closeAllConnections();
            await new Promise<void>((resolve, reject) =>
                server.close((error) =>
                    error == null ? resolve() : reject(error)
                )
            );
        }
    });
});
