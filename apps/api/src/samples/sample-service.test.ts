import Task from "true-myth/task";
import { describe, expect, it } from "vitest";
import { MockSampleStore } from "../../test/mocks/index.js";
import { SampleService } from "./sample-service.js";

describe("SampleService", () => {
    it("rejects invalid sample IDs without fetching a record or file URL", async () => {
        const store = new MockSampleStore();
        const service = new SampleService(store);

        const result = await service.getAudioUrl(
            "invalid",
            new AbortController().signal
        );

        expect(result.isErr && result.error.kind).toBe("invalid-sample-id");
        expect(store.getAudioUrl).not.toHaveBeenCalled();
    });

    it("preserves storage errors and passes cancellation to the sample lookup", async () => {
        const store = new MockSampleStore();
        const service = new SampleService(store);
        const { signal } = new AbortController();

        store.getAudioUrl.mockReturnValue(Task.reject({ kind: "not-found" }));

        const result = await service.getAudioUrl("sample000000001", signal);

        expect(result.isErr && result.error.kind).toBe("not-found");
        expect(store.getAudioUrl).toHaveBeenCalledExactlyOnceWith(
            "sample000000001",
            signal
        );
    });
});
