import {
    SongAmbienceFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
} from "@beets/common/testing";
import Task from "true-myth/task";
import { assert, describe, expect, it } from "vitest";
import { MockSampleStore, MockSongStore } from "../../test/mocks/index.js";
import { SongService } from "./song-service.js";

describe("SongService", () => {
    it.each([undefined, {}, { ...SongFactory.build(), title: "" }])(
        "rejects malformed Songs before accessing storage: %j",
        async (input) => {
            const store = new MockSongStore();
            const samples = new MockSampleStore();
            const service = new SongService(store, samples);

            const result = await service.upsert("song00000000001", input);

            assert(result.isErr);
            expect(result.error.kind).toBe("invalid-song");
            expect(samples.getDurations).not.toHaveBeenCalled();
            expect(store.upsert).not.toHaveBeenCalled();
        }
    );

    it("rejects an ID mismatch before accessing storage", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);

        const result = await service.upsert(
            "song00000000002",
            SongFactory.build()
        );

        assert(result.isErr);
        expect(result.error).toEqual({
            kind: "invalid-song",
            message: "Song ID does not match the request path",
        });
        expect(samples.getDurations).not.toHaveBeenCalled();
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it("rejects a missing event sample reference before saving", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build({
                                sampleId: "missing00000001",
                            }),
                        ],
                    }),
                ],
            },
        });

        const result = await service.upsert(song.id, song);

        assert(result.isErr);
        expect(result.error).toEqual({
            kind: "invalid-song",
            message: "Missing samples: missing00000001",
        });
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it("rejects a missing ambience sample reference before saving", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const song = SongFactory.build({
            definition: {
                ambience: [
                    SongAmbienceFactory.build({ sampleId: "missing00000001" }),
                ],
            },
        });

        const result = await service.upsert(song.id, song);

        assert(result.isErr);
        expect(result.error).toEqual({
            kind: "invalid-song",
            message: "Missing samples: missing00000001",
        });
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it.each([
        { durationSeconds: undefined, offsetSeconds: 0.5 },
        { durationSeconds: 0.2, offsetSeconds: 0.4 },
    ])("rejects an event exceeding its source region: %j", async (region) => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [SongEventFactory.build(region)],
                    }),
                ],
            },
        });

        const result = await service.upsert(song.id, song);

        assert(result.isErr);
        expect(result.error).toEqual({
            kind: "invalid-song",
            message: "Event event-1 exceeds its sample's source region",
        });
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it("accepts the source-region tolerance and preserves the edited document", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const song = SongFactory.build({
            definition: {
                layers: [
                    SongLayerFactory.build({
                        events: [
                            SongEventFactory.build({ durationSeconds: 0.501 }),
                        ],
                    }),
                ],
            },
        });

        const result = await service.upsert(song.id, song);

        assert(result.isOk);
        expect(result.value).toEqual({ created: true, song });
        expect(store.upsert).toHaveBeenCalledExactlyOnceWith(song);
    });

    it("looks up each sounding sample once and preserves empty track mix settings", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const event = SongEventFactory.build();
        const { sampleId } = event;
        const song = SongFactory.build({
            definition: {
                ambience: [
                    SongAmbienceFactory.build({
                        fadeSeconds: 0,
                        gain: 0.5,
                        sampleId,
                    }),
                ],
                layers: [
                    SongLayerFactory.build({
                        events: [
                            event,
                            SongEventFactory.build({ id: "event-2", sampleId }),
                        ],
                        sampleGains: { sample000000002: 0, [sampleId]: 0.3 },
                    }),
                ],
            },
        });

        const result = await service.upsert(song.id, song);

        assert(result.isOk);
        expect(result.value).toEqual({ created: true, song });
        expect(samples.getDurations).toHaveBeenCalledExactlyOnceWith([
            sampleId,
        ]);
    });

    it("reads Songs without requiring a sample lookup", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const song = SongFactory.build();

        const found = await service.get(song.id);
        const listed = await service.list();

        assert(found.isOk);
        expect(found.value).toEqual(song);
        assert(listed.isOk);
        expect(listed.value).toEqual([song]);
        expect(samples.getDurations).not.toHaveBeenCalled();
    });

    it("does not write when sample lookup fails", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const failure = {
            cause: new Error("offline"),
            kind: "storage-unavailable",
        } as const;

        samples.getDurations.mockReturnValue(Task.reject(failure));

        const song = SongFactory.build();

        const result = await service.upsert(song.id, song);

        assert(result.isErr);
        expect(result.error).toBe(failure);
        expect(store.upsert).not.toHaveBeenCalled();
    });

    it("returns a failed write without retrying it", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);
        const failure = {
            cause: new Error("response lost"),
            kind: "storage-unavailable",
        } as const;

        store.upsert.mockReturnValue(Task.reject(failure));

        const song = SongFactory.build();

        const result = await service.upsert(song.id, song);

        assert(result.isErr);
        expect(result.error).toBe(failure);
        expect(store.upsert).toHaveBeenCalledOnce();
    });

    it("rejects invalid lookup IDs without accessing storage", async () => {
        const store = new MockSongStore();
        const samples = new MockSampleStore();
        const service = new SongService(store, samples);

        const result = await service.get("invalid");

        assert(result.isErr);
        expect(result.error).toEqual({
            kind: "invalid-song",
            message: "Invalid song ID",
        });
        expect(store.get).not.toHaveBeenCalled();
    });
});
