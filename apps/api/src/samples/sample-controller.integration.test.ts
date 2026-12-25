import { ApiRoutes } from "@beets/common";
import { SampleFactory } from "@beets/common/testing";
import { isString } from "lodash-es";
import { once } from "node:events";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { createApp } from "../app.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

let runtime: Awaited<ReturnType<typeof createApp>>;

let server: ReturnType<typeof runtime.app.listen>;

let base: string;

let sampleId: string;

const token = "test-local-authoring-token";

describe("SampleController", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();

        const sample = await fixture.client.collection("samples").create({
            audio: new File(
                [new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
                "kick.mp3",
                { type: "audio/mpeg" }
            ),
            metadata: SampleFactory.build().metadata,
            name: "test/drums/kick",
        });

        sampleId = sample.id;
        runtime = await createApp(
            fixture.client,
            (error) => {
                throw error;
            },
            undefined,
            { songWriteToken: token }
        );
        server = runtime.app.listen(0, "127.0.0.1");
        await once(server, "listening");

        const address = server.address();

        if (address == null || isString(address)) {
            throw new Error("Missing HTTP port");
        }

        base = `http://127.0.0.1:${address.port}`;
    }, 15_000);

    afterAll(async () => {
        await runtime?.stop();

        if (server != null) {
            server.closeAllConnections();
            await new Promise<void>((resolve, reject) =>
                server.close((error) =>
                    error != null ? reject(error) : resolve()
                )
            );
        }

        await fixture?.stop();
    });

    it("returns API-relative audio URLs without exposing the private PocketBase origin", async () => {
        const samples = await fetch(base + ApiRoutes.Samples).then((response) =>
            response.json()
        );

        expect(samples[0].audioUrl).toBe(ApiRoutes.sampleAudio(sampleId));
        expect(samples[0].audioUrl).not.toContain(fixture.url);
    });

    it("preserves byte ranges, HEAD and missing-file responses through the Express proxy", async () => {
        const url = base + ApiRoutes.sampleAudio(sampleId);
        const partial = await fetch(url, { headers: { Range: "bytes=1-2" } });

        expect(partial.status).toBe(206);
        expect(partial.headers.get("Content-Range")).toBe("bytes 1-2/4");
        expect(partial.headers.get("Content-Length")).toBe("2");
        expect(new Uint8Array(await partial.arrayBuffer())).toEqual(
            new Uint8Array([0xfb, 0x90])
        );

        const head = await fetch(url, { method: "HEAD" });

        expect(head.status).toBe(200);
        expect(head.headers.get("Content-Length")).toBe("4");
        expect((await head.arrayBuffer()).byteLength).toBe(0);

        const modified = head.headers.get("Last-Modified");

        expect(modified).not.toBeNull();

        const cached = await fetch(url, {
            headers: { "If-Modified-Since": modified ?? "" },
        });

        expect(cached.status).toBe(304);

        const invalidRange = await fetch(url, {
            headers: { Range: "bytes=100-200" },
        });

        expect(invalidRange.status).toBe(416);
        await invalidRange.arrayBuffer();
        expect(
            (await fetch(base + ApiRoutes.sampleAudio("missing00000001")))
                .status
        ).toBe(404);
        expect(
            (await fetch(base + ApiRoutes.sampleAudio("invalid"))).status
        ).toBe(400);
    });

    it("lists samples and streams their audio through the API", async () => {
        const samples = await fetch(base + ApiRoutes.Samples).then((response) =>
            response.json()
        );

        expect(samples).toHaveLength(1);
        expect(samples[0]).toMatchObject({
            id: sampleId,
            name: "test/drums/kick",
        });

        const audio = await fetch(base + samples[0].audioUrl);

        expect(audio.ok).toBe(true);
        expect(new Uint8Array(await audio.arrayBuffer())).toEqual(
            new Uint8Array([0xff, 0xfb, 0x90, 0x00])
        );
    });
});
