import { ApiRoutes } from "@beets/common";
import { SongFactory } from "@beets/common/testing";
import { isString } from "lodash-es";
import { once } from "node:events";
import Task from "true-myth/task";
import { describe, expect, it } from "vitest";
import { MockSongService } from "../../test/mocks/index.js";
import { createControllerTestApp } from "../../test/support/create-controller-test-app.js";
import { SongController } from "../songs/song-controller.js";
import { SongService } from "../songs/song-service.js";

describe("AuthoringGuard", () => {
    it.each([
        [true, undefined, undefined, 201],
        [true, "configured-token", undefined, 201],
        [false, undefined, undefined, 403],
        [false, "configured-token", undefined, 401],
        [false, "configured-token", "wrong", 401],
        [false, "configured-token", "configured-token", 201],
    ] as const)(
        "enforces authoring access (local: %s, token: %s, supplied: %s)",
        async (localAuthoring, songWriteToken, supplied, status) => {
            const song = SongFactory.build();
            const service = new MockSongService();

            service.upsert.mockReturnValue(
                Task.resolve({ created: true, song })
            );

            const runtime = await createControllerTestApp(
                SongController,
                [{ provide: SongService, useValue: service }],
                { localAuthoring, songWriteToken }
            );
            const server = runtime.app.listen(0, "127.0.0.1");

            try {
                await once(server, "listening");

                const address = server.address();

                if (address == null || isString(address)) {
                    throw new Error("Missing HTTP port");
                }

                const url = `http://127.0.0.1:${address.port}${ApiRoutes.saveSong(song.id)}`;
                const response = await fetch(url, {
                    body: JSON.stringify(song),
                    headers: {
                        "Content-Type": "application/json",
                        ...(supplied == null
                            ? {}
                            : { Authorization: `Bearer ${supplied}` }),
                    },
                    method: "PUT",
                });

                expect(response.status).toBe(status);
                expect(service.upsert).toHaveBeenCalledTimes(
                    status === 201 ? 1 : 0
                );

                if (localAuthoring) {
                    const invalid = await fetch(url, {
                        body: "{invalid",
                        headers: { "Content-Type": "application/json" },
                        method: "PUT",
                    });

                    expect(invalid.status).toBe(400);
                    expect(await invalid.json()).toEqual({
                        error: "Invalid song JSON",
                    });
                    expect(service.upsert).toHaveBeenCalledTimes(1);
                }
            } finally {
                await runtime.stop();
                server.closeAllConnections();
                await new Promise<void>((resolve, reject) =>
                    server.close((error) =>
                        error == null ? resolve() : reject(error)
                    )
                );
            }
        }
    );
});
