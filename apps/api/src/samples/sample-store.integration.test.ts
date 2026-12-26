import { SampleFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";
import { SampleStore } from "./sample-store.js";

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

let samples: SampleStore;

let firstId: string;

let secondId: string;

describe("SampleStore", () => {
    beforeAll(async () => {
        fixture = await startPocketBase();
        samples = new SampleStore(fixture.client);

        const create = (name: string, duration: number) =>
            fixture.client.collection("samples").create({
                audio: new File(
                    [new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
                    "kick.mp3",
                    { type: "audio/mpeg" }
                ),
                metadata: { ...SampleFactory.build().metadata, duration },
                name,
            });

        firstId = (await create("first", 0.5)).id;
        secondId = (await create("second", 0.8)).id;
    }, 15_000);

    afterAll(async () => {
        await fixture?.stop();
    });

    it.each(["getDurations", "getMany"] as const)(
        "batches references, returning each once and leaving missing IDs absent, through %s",
        async (method) => {
            const missingIds = Array.from({ length: 99 }, (_value, index) =>
                index.toString().padStart(15, "0")
            );

            const result = await samples[method]([
                firstId,
                firstId,
                ...missingIds,
                secondId,
            ]);

            expect(result.isOk && result.value).toEqual(
                method === "getDurations"
                    ? new Map([
                          [firstId, 0.5],
                          [secondId, 0.8],
                      ])
                    : new Map([
                          [
                              firstId,
                              SampleFactory.build({
                                  id: firstId,
                                  name: "first",
                              }),
                          ],
                          [
                              secondId,
                              SampleFactory.build({
                                  id: secondId,
                                  metadata: { duration: 0.8 },
                                  name: "second",
                              }),
                          ],
                      ])
            );
        }
    );

    it.each(["getDurations", "getMany"] as const)(
        "returns a dependency error when sample storage cannot be reached through %s",
        async (method) => {
            const offline = new SampleStore(
                new PocketBase("http://127.0.0.1:1")
            );

            const result = await offline[method]([firstId]);

            expect(result.isErr && result.error.kind).toBe(
                "storage-unavailable"
            );
        }
    );

    it.each(["getDurations", "getMany"] as const)(
        "does not let unrelated malformed samples block referenced samples through %s",
        async (method) => {
            const invalid = await fixture.client.collection("samples").create({
                audio: new File(
                    [new Uint8Array([0xff, 0xfb, 0x90, 0x00])],
                    "invalid.mp3",
                    { type: "audio/mpeg" }
                ),
                metadata: { duration: -1 },
                name: `invalid-${method}`,
            });

            const valid = await samples[method]([firstId]);
            const malformed = await samples[method]([invalid.id]);

            expect(valid.isOk && valid.value).toEqual(
                method === "getDurations"
                    ? new Map([[firstId, 0.5]])
                    : new Map([
                          [
                              firstId,
                              SampleFactory.build({
                                  id: firstId,
                                  name: "first",
                              }),
                          ],
                      ])
            );
            expect(malformed.isErr && malformed.error.kind).toBe(
                "invalid-record"
            );
        }
    );
});
