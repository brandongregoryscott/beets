import { ApiEvents, ApiRoutes } from "@beets/common";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { createApp } from "../../src/app.js";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SseProbe } from "../support/sse-probe.js";
import { startTestApp } from "../support/start-test-app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("createApp", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it("maps typed failures and unexpected defects at the HTTP interface", async () => {
        const client = new PocketBase("http://127.0.0.1:1");
        const { close, services, url } = await startTestApp(client);
        const base = `${url}/song-stats/`;

        try {
            expect((await fetch(base + "x".repeat(101))).status).toBe(400);

            const unavailable = await fetch(base + "track");

            expect(unavailable.status).toBe(503);
            expect(await unavailable.json()).toEqual({
                error: "song stats unavailable",
            });
            expect(
                (await fetch(base + "track/like", { method: "POST" })).status
            ).toBe(503);

            const bug = new Error("unexpected internal details");

            vi.spyOn(services.songStats, "get").mockImplementationOnce(() => {
                throw bug;
            });

            const unexpected = await fetch(base + "track");

            expect(unexpected.status).toBe(500);
            expect(await unexpected.json()).toEqual({
                error: "internal server error",
            });
        } finally {
            await close();
        }
    });

    async function startBundle() {
        // The build is a prerequisite of test:integration, ensuring runtime metadata
        // assumptions cannot pass TypeScript tests but fail in the deployed bundle.
        const bundle = (await import("../../dist/app.js" as string)) as {
            createApp: typeof createApp;
        };

        return startTestApp(fixture.client, {}, bundle.createApp);
    }

    it("the production bundle composes services and serves real PocketBase data", async () => {
        const running = await startBundle();
        const url = `${running.url}/song-stats/production%2Ftrack`;

        try {
            expect(
                await fetch(url).then((response) => response.json())
            ).toEqual({
                dislikes: 0,
                likes: 0,
                listens: 0,
                songId: "production/track",
            });
            expect(
                await fetch(`${url}/like`, { method: "POST" }).then(
                    (response) => response.json()
                )
            ).toEqual({
                dislikes: 0,
                likes: 1,
                listens: 0,
                songId: "production/track",
            });
        } finally {
            await running.close();
        }
    });

    it("runs the production ESM bundle's stream routes", async () => {
        const running = await startBundle();
        const browser = new SseProbe();

        try {
            await browser.open(running.url + ApiRoutes.listenerEvents("lofi"));
            expect(await browser.next()).toEqual({
                data: { count: 1, station: "lofi" },
                event: ApiEvents.Listeners,
            });
        } finally {
            await browser.close();
            await running.close();
        }
    });
});
