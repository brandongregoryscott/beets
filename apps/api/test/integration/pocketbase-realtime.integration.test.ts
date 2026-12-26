import { EventSource } from "eventsource";
import PocketBase from "pocketbase";
import { describe, afterAll, beforeAll, expect, it, vi } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SongStatsStore } from "../../src/song-stats/song-stats-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

describe("PocketBase realtime subscriptions", () => {
    beforeAll(async () => {
        vi.stubGlobal("EventSource", EventSource);
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
        vi.unstubAllGlobals();
    });

    it("reports successful resubscriptions so the Node bridge can repair missed invalidations", async () => {
        const reconnecting = new PocketBase(fixture.url);

        reconnecting.autoCancellation(false);
        reconnecting.authStore.save(
            fixture.client.authStore.token,
            fixture.client.authStore.record
        );

        let connections = 0;
        const changes: string[] = [];
        const stopConnect = await reconnecting.realtime.subscribe(
            "PB_CONNECT",
            () => {
                connections++;
            }
        );
        const stopChanges = await reconnecting
            .collection("songStats")
            .subscribe("*", (event) => {
                changes.push(event.record.songId);
            });

        try {
            await vi.waitFor(() => expect(connections).toBe(1));
            await fixture.restart();
            await vi.waitFor(
                () => expect(connections).toBeGreaterThanOrEqual(2),
                {
                    timeout: 10_000,
                }
            );

            const store = new SongStatsStore(fixture.client);

            expect(
                (await store.increment("after-reconnect", "listen")).isOk
            ).toBe(true);
            await vi.waitFor(() =>
                expect(changes).toContain("after-reconnect")
            );
        } finally {
            await stopChanges();
            await stopConnect();
        }
    });
});
