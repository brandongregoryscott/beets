import PocketBase, { ClientResponseError } from "pocketbase";
import { describe, expect, it, vi } from "vitest";
import { SongStatsStore } from "./song-stats-store.js";

describe("SongStatsStore", () => {
    it("maps synchronous SDK throws and promise rejections into typed failures without retrying writes", async () => {
        const client = new PocketBase("http://127.0.0.1:1");

        vi.spyOn(client.collection("songStats"), "getList").mockResolvedValue({
            items: [
                {
                    collectionId: "stats",
                    collectionName: "songStats",
                    id: "existing",
                    songId: "track",
                },
            ],
            page: 1,
            perPage: 1,
            totalItems: 1,
            totalPages: 1,
        });

        const send = vi
            .spyOn(client, "send")
            .mockImplementationOnce(() => {
                throw new TypeError("external sync throw");
            })
            .mockRejectedValueOnce(new Error("external rejection"));
        const store = new SongStatsStore(client);

        for (let index = 0; index < 2; index++) {
            const result = await store.increment("track", "like");

            expect(result.isErr && result.error.kind).toBe(
                "write-outcome-unknown"
            );
        }

        expect(send).toHaveBeenCalledTimes(2);
    });

    it("keeps ambiguous server failures and malformed write responses non-retryable", async () => {
        const client = new PocketBase("http://127.0.0.1:1");

        vi.spyOn(client.collection("songStats"), "getList").mockResolvedValue({
            items: [
                {
                    collectionId: "stats",
                    collectionName: "songStats",
                    id: "existing",
                    songId: "track",
                },
            ],
            page: 1,
            perPage: 1,
            totalItems: 1,
            totalPages: 1,
        });

        const send = vi
            .spyOn(client, "send")
            .mockRejectedValueOnce(new ClientResponseError({ status: 503 }))
            .mockResolvedValueOnce({
                dislikes: 0,
                likes: "invalid",
                listens: 0,
                songId: "track",
            });
        const store = new SongStatsStore(client);

        for (let index = 0; index < 2; index++) {
            const result = await store.increment("track", "like");

            expect(result.isErr && result.error.kind).toBe(
                "write-outcome-unknown"
            );
        }

        expect(send).toHaveBeenCalledTimes(2);
    });

    it("does not submit an increment when record lookup fails", async () => {
        const client = new PocketBase("http://127.0.0.1:1");

        vi.spyOn(client.collection("songStats"), "getList").mockRejectedValue(
            new Error("unavailable")
        );

        const batch = vi.spyOn(client, "createBatch");

        const result = await new SongStatsStore(client).increment(
            "track",
            "like"
        );

        expect(result.isErr && result.error.kind).toBe("storage-unavailable");
        expect(batch).not.toHaveBeenCalled();
    });

    it.each([
        { response: [] },
        { response: [null] },
        {
            response: [
                { body: { likes: "bad", songId: "track" }, status: 200 },
            ],
        },
        { response: [{ body: {}, status: 400 }] },
    ])(
        "treats malformed batch responses as ambiguous without replaying: %j",
        async ({ response }) => {
            const client = new PocketBase("http://127.0.0.1:1");

            vi.spyOn(
                client.collection("songStats"),
                "getList"
            ).mockResolvedValue({
                items: [
                    {
                        collectionId: "stats",
                        collectionName: "songStats",
                        id: "existing",
                        songId: "track",
                    },
                ],
                page: 1,
                perPage: 1,
                totalItems: 1,
                totalPages: 1,
            });

            const send = vi.spyOn(client, "send").mockResolvedValue(response);

            const result = await new SongStatsStore(client).increment(
                "track",
                "like"
            );

            expect(result.isErr && result.error.kind).toBe(
                "write-outcome-unknown"
            );
            expect(send).toHaveBeenCalledExactlyOnceWith(
                "/api/batch",
                expect.anything()
            );
        }
    );
});
