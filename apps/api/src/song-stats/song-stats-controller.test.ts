import type { Server } from "node:http";
import { ApiRoutes } from "@beets/common";
import { once } from "node:events";
import Task from "true-myth/task";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MockSongStatsStore } from "../../test/mocks/index.js";
import { createControllerTestApp } from "../../test/support/create-controller-test-app.js";
import { listeningUrl } from "../../test/support/start-test-app.js";
import { SongStatsEvents } from "../realtime/song-stats-events.js";
import { SongStatsController } from "./song-stats-controller.js";
import { SongStatsService } from "./song-stats-service.js";

let store: MockSongStatsStore;

let runtime: Awaited<ReturnType<typeof createControllerTestApp>>;

let server: Server;

let base: string;

describe("SongStatsController", () => {
    beforeEach(async () => {
        store = new MockSongStatsStore();
        runtime = await createControllerTestApp(SongStatsController, [
            {
                provide: SongStatsService,
                useValue: new SongStatsService(store, new SongStatsEvents()),
            },
        ]);
        server = runtime.app.listen(0, "127.0.0.1");
        base = await listeningUrl(server);
    });

    afterEach(async () => {
        await runtime.stop();
        server.close();
        server.closeAllConnections();
        await once(server, "close");
    });

    it("rejects an invalid Song ID", async () => {
        const response = await fetch(base + `/song-stats/${"x".repeat(101)}`);

        expect(response.status).toBe(400);
        expect(store.get).not.toHaveBeenCalled();
    });

    it.each([
        ["storage-failed", 500, "failed to access song stats"],
        ["storage-unavailable", 503, "song stats unavailable"],
        ["write-outcome-unknown", 503, "song stats write outcome unknown"],
    ] as const)("maps %s to HTTP %s", async (kind, status, error) => {
        store.increment.mockReturnValue(
            Task.reject({ cause: new Error("private details"), kind })
        );

        const response = await fetch(
            base + ApiRoutes.songStatsFeedback("track", "like"),
            { method: "POST" }
        );

        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ error });
    });

    it("hides the details of an unexpected defect", async () => {
        store.get.mockImplementation(() => {
            throw new Error("private details");
        });

        const response = await fetch(base + "/song-stats/track");

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: "internal server error",
        });
    });
});
