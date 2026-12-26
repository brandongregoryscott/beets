import { ApiEvents, ApiRoutes } from "@beets/common";
import {
    describe,
    afterAll,
    afterEach,
    beforeAll,
    expect,
    it,
    vi,
} from "vitest";
import type { TestApp } from "../../test/support/start-test-app.js";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SseProbe } from "../../test/support/sse-probe.js";
import { startTestApp } from "../../test/support/start-test-app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

let running: TestApp | undefined;

const probes: SseProbe[] = [];

describe("StreamsController", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterEach(async () => {
        await running?.close();
        running = undefined;
        await Promise.all(probes.splice(0).map((probe) => probe.close()));
    });

    afterAll(async () => fixture?.stop());

    async function open(url: string): Promise<SseProbe> {
        const probe = new SseProbe();

        probes.push(probe);
        await probe.open(url);

        return probe;
    }

    async function app() {
        running = await startTestApp(fixture.client);

        return running;
    }

    it("preserves real HTTP listener membership, station switching and shutdown", async () => {
        const { stop, url } = await app();
        const first = await open(url + ApiRoutes.listenerEvents("boombap"));

        expect(await first.next()).toEqual({
            data: { count: 1, station: "boombap" },
            event: ApiEvents.Listeners,
        });
        expect(first.response?.headers.get("content-type")).toContain(
            "text/event-stream"
        );
        expect(first.response?.headers.get("cache-control")).toBe("no-cache");
        expect(first.response?.headers.get("x-accel-buffering")).toBe("no");

        const second = await open(url + ApiRoutes.listenerEvents("boombap"));

        expect(await first.next()).toEqual({
            data: { count: 2, station: "boombap" },
            event: ApiEvents.Listeners,
        });
        expect(await second.next()).toEqual({
            data: { count: 2, station: "boombap" },
            event: ApiEvents.Listeners,
        });

        await second.close();
        expect(await first.next()).toEqual({
            data: { count: 1, station: "boombap" },
            event: ApiEvents.Listeners,
        });

        const switched = await open(url + ApiRoutes.listenerEvents("lofi"));

        expect(await switched.next()).toEqual({
            data: { count: 1, station: "lofi" },
            event: ApiEvents.Listeners,
        });

        const stats = await open(url + ApiRoutes.songStatsEvents("track/?雨"));

        expect(await stats.next()).toEqual({
            data: { songId: "track/?雨" },
            event: ApiEvents.SongStats,
        });
        expect(
            await (await fetch(url + ApiRoutes.listenerCount())).json()
        ).toEqual({ count: 2 });
        expect(
            await (await fetch(url + ApiRoutes.listenerCount("boombap"))).json()
        ).toEqual({ count: 1, station: "boombap" });

        await stop();
        await stop();
        await vi.waitFor(() =>
            expect([first, switched, stats].every((probe) => probe.ended)).toBe(
                true
            )
        );
        expect(
            await (await fetch(url + ApiRoutes.listenerCount())).json()
        ).toEqual({ count: 0 });
        expect(
            (await fetch(url + ApiRoutes.listenerEvents("boombap"))).status
        ).toBe(503);
    });

    it("notifies only the liked Song's watchers", async () => {
        const { url } = await app();
        const liked = await open(url + ApiRoutes.songStatsEvents("liked"));
        const other = await open(url + ApiRoutes.songStatsEvents("other"));

        await liked.next();
        await other.next();

        const response = await fetch(
            url + ApiRoutes.songStatsFeedback("liked", "like"),
            { method: "POST" }
        );

        expect(response.status).toBe(200);
        expect(await liked.next()).toEqual({
            data: { songId: "liked" },
            event: ApiEvents.SongStats,
        });
        expect(liked.frames).toHaveLength(0);
        expect(other.frames).toHaveLength(0);
    });

    it("rejects invalid station/Song IDs before opening an SSE response", async () => {
        const { url } = await app();

        for (const path of [
            "/listeners/events",
            "/listeners/events?station=",
            "/listeners/events?station=Bad",
            "/listeners/events?station=a&station=b",
            "/listeners/count?station=-bad",
            ApiRoutes.listenerCount("a".repeat(65)),
            ApiRoutes.listenerEvents("lofi\n"),
            ApiRoutes.songStatsEvents("😀".repeat(101)),
        ]) {
            const response = await fetch(url + path);

            expect(response.status, path).toBe(400);
            expect(response.headers.get("content-type")).toContain(
                "application/json"
            );
        }

        expect(
            await (await fetch(url + "/listeners/count?station=")).json()
        ).toEqual({ count: 0 });
    });
});
