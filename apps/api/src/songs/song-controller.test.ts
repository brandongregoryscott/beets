import type { Server } from "node:http";
import { ApiRoutes } from "@beets/common";
import { SongFactory } from "@beets/common/testing";
import { HttpException } from "@nestjs/common";
import { isString } from "lodash-es";
import { once } from "node:events";
import Task from "true-myth/task";
import { describe, afterEach, beforeEach, expect, it } from "vitest";
import type { CreateSongError } from "./song-service.js";
import { MockSongService } from "../../test/mocks/index.js";
import { createControllerTestApp } from "../../test/support/create-controller-test-app.js";
import { SongController } from "./song-controller.js";
import { SongService } from "./song-service.js";

let service: MockSongService;

let runtime: Awaited<ReturnType<typeof createControllerTestApp>>;

let server: Server;

let base: string;

describe("SongController", () => {
    beforeEach(async () => {
        service = new MockSongService();
        runtime = await createControllerTestApp(
            SongController,
            [{ provide: SongService, useValue: service }],
            { songWriteToken: "authoring-token" }
        );
        server = runtime.app.listen(0, "127.0.0.1");
        await once(server, "listening");

        const address = server.address();

        if (address == null || isString(address)) {
            throw new Error("Missing HTTP port");
        }

        base = `http://127.0.0.1:${address.port}`;
    });

    afterEach(async () => {
        await runtime?.stop();
        server.closeAllConnections();

        await new Promise<void>((resolve, reject) => {
            server.close((error) =>
                error != null ? reject(error) : resolve()
            );
        });
    });

    function upsert(
        body = JSON.stringify(SongFactory.build()),
        token = "authoring-token"
    ) {
        return fetch(base + ApiRoutes.saveSong(SongFactory.build().id), {
            body,
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            method: "PUT",
        });
    }

    it.each([true, false])(
        "maps the upsert outcome to the existing HTTP response (created: %s)",
        async (created) => {
            const song = SongFactory.build();

            service.upsert.mockReturnValue(Task.resolve({ created, song }));

            const response = await upsert();
            const body: unknown = await response.json();

            expect(response.status).toBe(created ? 201 : 200);
            expect(response.headers.get("Cache-Control")).toBe("no-store");
            expect(body).toEqual(song);
            expect(service.upsert).toHaveBeenCalledExactlyOnceWith(
                song.id,
                song
            );
        }
    );

    it("rejects unauthorized requests before parsing their bodies or calling the service", async () => {
        const response = await upsert("{invalid", "wrong");
        const body: unknown = await response.json();

        expect(response.status).toBe(401);
        expect(body).toEqual({ error: "Invalid authoring token" });
        expect(service.upsert).not.toHaveBeenCalled();
    });

    it("rejects malformed JSON before calling the service", async () => {
        const response = await upsert("{invalid");
        const body: unknown = await response.json();

        expect(response.status).toBe(400);
        expect(body).toEqual({ error: "Invalid song JSON" });
        expect(service.upsert).not.toHaveBeenCalled();
    });

    const failures: [CreateSongError, number, string][] = [
        [
            {
                cause: new Error("private stored content"),
                kind: "invalid-record",
            },
            500,
            "internal server error",
        ],
        [
            {
                cause: new HttpException(
                    { error: "private dependency details" },
                    418
                ),
                kind: "unexpected",
            },
            500,
            "internal server error",
        ],
        [
            { kind: "invalid-song", message: "Missing samples: example" },
            400,
            "Missing samples: example",
        ],
        [{ kind: "not-found" }, 404, "Song not found"],
        [
            {
                cause: new Error("private storage details"),
                kind: "storage-unavailable",
            },
            503,
            "Songs unavailable",
        ],
    ];

    it.each(failures)(
        "maps %j to HTTP %s without leaking storage details",
        async (failure, status, message) => {
            service.upsert.mockReturnValue(Task.reject(failure));

            const response = await upsert();
            const body: unknown = await response.json();

            expect(response.status).toBe(status);
            expect(response.headers.get("Cache-Control")).toBe("no-store");
            expect(body).toEqual({ error: message });
        }
    );
});
