// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleAudition } from "@/audio/sample-audition";
import { renderHook } from "@/test/render-hook";
import { useAudition } from "./use-audition";

vi.mock("tone", () => ({}));

describe("useAudition", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("subscribes while mounted and stops playback on unmount", async () => {
        const stop = vi.spyOn(SampleAudition, "stop");
        const hook = await renderHook(useAudition, undefined);

        expect(hook.current.playingId).toBeUndefined();
        expect(stop).not.toHaveBeenCalled();

        await hook.unmount();

        expect(stop).toHaveBeenCalledOnce();
    });
});
