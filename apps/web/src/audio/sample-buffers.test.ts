import { PreparedSampleFactory } from "@beets/common/testing";
import * as Tone from "tone";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SampleBuffers } from "@/audio/sample-buffers";

const mocks = vi.hoisted(() => ({
    dispose: vi.fn(),
    load: vi.fn(async (_url: string): Promise<void> => undefined),
}));

vi.mock("tone", () => ({
    ToneAudioBuffer: class {
        dispose = mocks.dispose;

        load = mocks.load;
    },
}));

/** The cache lives as long as the app, so each test uses its own sample IDs. */
describe("SampleBuffers", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("loads each sample's own audio URL once and caches it", async () => {
        const kick = sample("cached/kick");
        const snare = sample("cached/snare");

        await SampleBuffers.load([kick, snare]);
        await SampleBuffers.load([kick]);

        expect(mocks.load.mock.calls).toEqual([[kick.file], [snare.file]]);
        expect(SampleBuffers.get(kick.id)).toBeInstanceOf(Tone.ToneAudioBuffer);
        expect(SampleBuffers.get("cached/unrequested")).toBeUndefined();
    });

    it("coalesces simultaneous and duplicate samples into one load", async () => {
        const kick = sample("shared/kick");

        await Promise.all([
            SampleBuffers.load([kick, kick]),
            SampleBuffers.load([kick]),
        ]);

        expect(mocks.load).toHaveBeenCalledOnce();
    });

    it("shares failures and permits a later retry", async () => {
        const failure = new Error("download failed");
        const kick = sample("retry/kick");

        mocks.load.mockRejectedValueOnce(failure);

        const result = await Promise.allSettled([
            SampleBuffers.load([kick]),
            SampleBuffers.load([kick]),
        ]);

        expect(result).toEqual([
            { reason: failure, status: "rejected" },
            { reason: failure, status: "rejected" },
        ]);
        expect(mocks.load).toHaveBeenCalledOnce();
        expect(mocks.dispose).toHaveBeenCalledOnce();

        await SampleBuffers.load([kick]);
        expect(SampleBuffers.get(kick.id)).toBeDefined();
    });

    it("loads IDs from a library, failing rather than omitting one", async () => {
        const kick = sample("library/kick");
        const library = { [kick.id]: kick };

        await expect(
            SampleBuffers.loadIds([kick.id, "library/ghost"], library)
        ).rejects.toThrow("Missing sample: library/ghost");
        expect(mocks.load).not.toHaveBeenCalled();

        await SampleBuffers.loadIds([kick.id], library);
        expect(SampleBuffers.get(kick.id)).toBeDefined();
    });
});

function sample(id: string) {
    return PreparedSampleFactory.build({ file: `/samples/${id}/audio`, id });
}
