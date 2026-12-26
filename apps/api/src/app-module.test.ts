import PocketBase from "pocketbase";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";

describe("createApp", () => {
    it("shares dependencies inside an application and isolates separate applications", async () => {
        const firstApp = await createApp(
            new PocketBase("http://127.0.0.1:1"),
            vi.fn()
        );
        const secondApp = await createApp(
            new PocketBase("http://127.0.0.1:1"),
            vi.fn()
        );
        const first = firstApp.services;
        const second = secondApp.services;

        expect(first.songStats).not.toBe(second.songStats);
        expect(first.songStats.store).not.toBe(second.songStats.store);
        expect(first.songs).not.toBe(second.songs);
        expect(first.songs.store).not.toBe(second.songs.store);
        expect(first.songs.samples).not.toBe(second.songs.samples);
        expect(first.songController.service).toBe(first.songs);
        expect(first.songStatsController.service).toBe(first.songStats);
        expect(first.playlistController.service).toBe(first.playlists);
        expect(first.stationController.service).toBe(first.stations);
        expect(first.sampleController.service).toBe(first.samples);
        expect(first.playlists.songs).toBe(first.songs.store);
        expect(first.stations.songs).toBe(first.songs.store);
        expect(first.stations.playlists).toBe(first.playlists.store);
        expect(first.stations.samples).toBe(first.samples.store);
        expect(first.songs.samples).toBe(first.samples.store);
        expect(first.stations).not.toBe(second.stations);
        expect(first.feed).not.toBe(second.feed);
        await firstApp.stop();
        await secondApp.stop();
    });
});
