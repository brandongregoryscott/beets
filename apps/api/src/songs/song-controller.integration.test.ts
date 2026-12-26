import type { Song } from "@beets/common";
import { ApiRoutes } from "@beets/common";
import {
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "@beets/common/testing";
import { describe, beforeAll, expect, it } from "vitest";
import { setUpTestApi } from "../../test/support/set-up-test-api.js";

const api = setUpTestApi();

let base: string;

let sampleId: string;

let sampledSong: typeof SongFactory;

const token = "test-local-authoring-token";

describe("SongController", () => {
    beforeAll(async () => {
        sampleId = await api.createSample();
        sampledSong = SongFactory.params({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [SongEventFactory.build({ sampleId })],
                    }),
                ],
            },
        });
        base = await api.start({ songWriteToken: token });
    }, 15_000);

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

        const native = await api.client.collection("songs").getOne(input.id);

        expect(native.samples).toEqual([sampleId]);
        expect(native.definition).toEqual(edited.definition);

        const other = await api.start();

        expect(
            await fetch(other + ApiRoutes.song(input.id)).then((response) =>
                response.json()
            )
        ).toEqual(edited);
        expect(
            (
                await fetch(other + ApiRoutes.saveSong(input.id), {
                    method: "PUT",
                })
            ).status
        ).toBe(403);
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
