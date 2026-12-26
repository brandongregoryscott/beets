import { ApiRoutes } from "@beets/common";
import { describe, beforeAll, expect, it } from "vitest";
import { setUpTestApi } from "../../test/support/set-up-test-api.js";

const api = setUpTestApi();

let base: string;

let sampleId: string;

const token = "test-local-authoring-token";

describe("SampleController", () => {
    beforeAll(async () => {
        sampleId = await api.createSample();
        base = await api.start({ songWriteToken: token });
    }, 15_000);

    it("returns API-relative audio URLs without exposing the private PocketBase origin", async () => {
        const samples = await fetch(base + ApiRoutes.Samples).then((response) =>
            response.json()
        );

        expect(samples[0].audioUrl).toBe(ApiRoutes.sampleAudio(sampleId));
        expect(samples[0].audioUrl).not.toContain(api.pocketbaseUrl);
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
