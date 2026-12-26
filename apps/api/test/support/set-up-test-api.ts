/* eslint-disable vitest/require-top-level-describe -- Hooks register in the calling suite. */
import type { StationSnapshot } from "@beets/common";
import type PocketBase from "pocketbase";
import { SampleFactory } from "@beets/common/testing";
import { uniqBy } from "lodash-es";
import { afterAll, beforeAll } from "vitest";
import type { ApplicationSettings } from "../../src/runtime/application-settings.js";
import type { TestApp } from "./start-test-app.js";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { startTestApp } from "./start-test-app.js";

/** Gives a suite its own PocketBase and stops every app started against it. */
function setUpTestApi() {
    const apps: TestApp[] = [];
    let fixture: Awaited<ReturnType<typeof startPocketBase>>;

    beforeAll(async () => {
        fixture = await startPocketBase();
    }, 15_000);

    afterAll(async () => {
        await Promise.all(apps.map((app) => app.close()));
        await fixture?.stop();
    });

    return {
        get client(): PocketBase {
            return fixture.client;
        },
        /** Uploads a four-byte sample and returns its ID. */
        async createSample(): Promise<string> {
            const { id } = await fixture.client.collection("samples").create({
                audio: new File(
                    [new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
                    "kick.mp3",
                    { type: "audio/mpeg" }
                ),
                metadata: SampleFactory.build().metadata,
                name: "test/drums/kick",
            });

            return id;
        },

        async createSongs(songs: StationSnapshot["songs"]): Promise<void> {
            for (const song of uniqBy(songs, "id")) {
                await fixture.client.collection("songs").create(song);
            }
        },

        get pocketbaseUrl(): string {
            return fixture.url;
        },

        /** Starts an app and returns its URL. */
        async start(options: ApplicationSettings = {}): Promise<string> {
            const app = await startTestApp(fixture.client, options);

            apps.push(app);

            return app.url;
        },
    };
}

/** Saves a document through an authoring route. */
function putDocument(url: string, body: unknown, token: string) {
    return fetch(url, {
        body: JSON.stringify(body),
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        method: "PUT",
    });
}

export { putDocument, setUpTestApi };
