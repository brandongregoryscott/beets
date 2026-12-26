// @vitest-environment jsdom
import { SampleFactory } from "@beets/common/testing";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderQueryHook, settle } from "@/test/render-query-hook";
import { useSampleLibrary } from "./use-sample-library";

describe("useSampleLibrary", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    const mount = () => renderQueryHook(useSampleLibrary, undefined);

    it("loads uploaded samples from the API with record IDs, source names and audio URLs", async () => {
        const record = SampleFactory.build({ name: "apple" });
        const second = SampleFactory.build({
            id: "sample000000002",
            name: "Zebra",
        });
        const request = vi.fn(async (_url: string, _options?: RequestInit) =>
            Response.json([second, record])
        );

        vi.stubGlobal("fetch", request);

        const hook = await mount();

        await settle(() => expect(hook.current.isLoading).toBe(false));
        expect(hook.current.error).toBeUndefined();
        expect(request.mock.calls[0][0]).toMatch(/\/samples$/);
        expect(hook.current.samples[0]).toMatchObject({
            duration: record.metadata.duration,
            id: record.id,
            name: record.name,
        });
        expect(hook.current.samples[0].file).toContain(record.audioUrl);
    });

    it("cancels the sample request on cleanup", async () => {
        const pending = Promise.withResolvers<Response>();

        const request = vi.fn(
            (_url: string, _options?: RequestInit) => pending.promise
        );

        vi.stubGlobal("fetch", request);

        const hook = await mount();

        expect(hook.current.isLoading).toBe(true);
        await hook.unmount();
        expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
        await act(async () => {
            pending.resolve(Response.json([SampleFactory.build()]));
        });
    });

    it("reports API failures instead of falling back to a bundled manifest", async () => {
        const error = { error: "offline" };
        const response = Response.json(error, { status: 503 });

        vi.stubGlobal(
            "fetch",
            vi.fn(async () => response)
        );

        const hook = await mount();

        await settle(() => expect(hook.current.isLoading).toBe(false));
        expect(hook.current.error).toContain(error.error);
        expect(hook.current.samples).toEqual([]);
    });
});
