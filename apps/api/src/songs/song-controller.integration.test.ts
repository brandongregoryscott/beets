import type { Song } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import {
    SampleFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "@beets/common/testing";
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

let sampledSong: typeof SongFactory;

const token = "test-local-authoring-token";

describe("SongController", () => {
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
        sampledSong = SongFactory.params({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [SongEventFactory.build({ sampleId })],
                    }),
                ],
            },
        });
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

    function save(input: Song, authorization = `Bearer ${token}`) {
        return fetch(base + ApiRoutes.saveSong(input.id), {
            body: JSON.stringify(input),
            headers: {
                Authorization: authorization,
                "Content-Type": "application/json",
            },
            method: "PUT",
        });
    }

    it("persists the exact edited song across API instances", async () => {
        const input = sampledSong.build();
        const created = await save(input);

        expect(created.status).toBe(201);
        expect(await created.json()).toEqual(input);

        const edited = sampledSong.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            ...input.definition.layers[0].events,
                            SongEventFactory.build({
                                atBeat: 2.25,
                                id: "manually-added",
                                sampleId,
                            }),
                        ],
                        gain: 0.25,
                    }),
                ],
            },
        });

        expect((await save(edited)).status).toBe(200);

        const native = await fixture.client
            .collection("songs")
            .getOne(input.id);

        expect(native.samples).toEqual([sampleId]);
        expect(native.definition).toEqual(edited.definition);

        const other = await createApp(fixture.client, (error) => {
            throw error;
        });
        const otherServer = other.app.listen(0, "127.0.0.1");

        try {
            await once(otherServer, "listening");

            const address = otherServer.address();

            if (address == null || isString(address)) {
                throw new Error("No HTTP port");
            }

            const url = `http://127.0.0.1:${address.port}`;

            expect(
                await fetch(url + ApiRoutes.song(input.id)).then((response) =>
                    response.json()
                )
            ).toEqual(edited);
            expect(
                (
                    await fetch(url + ApiRoutes.saveSong(input.id), {
                        method: "PUT",
                    })
                ).status
            ).toBe(403);
        } finally {
            await other.stop();
            await new Promise<void>((resolve, reject) =>
                otherServer.close((error) =>
                    error != null ? reject(error) : resolve()
                )
            );
        }
    });

    it("rejects unauthorized, invalid and broken sample references before writing", async () => {
        expect((await save(sampledSong.build(), "Bearer wrong")).status).toBe(
            401
        );

        for (const overrides of [
            { sampleId: "missing00000001" },
            { offsetSeconds: 0.6 },
            { durationSeconds: 0.6 },
        ]) {
            const invalid = sampledSong.build({
                definition: {
                    layers: [
                        SongLayerFactory.build({
                            events: [
                                SongEventFactory.build({
                                    sampleId,
                                    ...overrides,
                                }),
                            ],
                        }),
                    ],
                },
            });

            expect((await save(invalid)).status).toBe(400);
        }

        expect(
            (await fetch(base + ApiRoutes.song("song00000000002"))).status
        ).toBe(404);
        expect((await fetch(base + ApiRoutes.song("bad"))).status).toBe(400);
        expect(
            (
                await fetch(base + ApiRoutes.saveSong(sampledSong.build().id), {
                    body: "{invalid",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    method: "PUT",
                })
            ).status
        ).toBe(400);
    });

    it("keeps the Song document limit at 10 MB", async () => {
        const request = (size: number) =>
            fetch(base + ApiRoutes.saveSong(sampledSong.build().id), {
                body: JSON.stringify({ padding: "x".repeat(size) }),
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                method: "PUT",
            });

        // A document above the Playlist/Station limit still reaches Song validation.
        const invalid = await request(1_100_000);

        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toEqual({
            error: "A song needs a valid record ID and title (1–200 characters)",
        });

        const oversized = await request(11_000_000);

        expect(oversized.status).toBe(413);
        expect(await oversized.json()).toEqual({
            error: "Song exceeds the 10 MB document limit",
        });
    });
});
