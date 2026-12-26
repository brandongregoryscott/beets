import type * as Fs from "node:fs/promises";
import { describe, beforeEach, expect, it, vi } from "vitest";
import { collect } from "../fix-mono.ts";

const mocks = vi.hoisted(() => ({ stat: vi.fn() }));

vi.mock("node:fs/promises", async (original) => ({
    ...(await original<typeof Fs>()),
    stat: mocks.stat,
}));

describe("collect", () => {
    beforeEach(() => {
        mocks.stat.mockReset();
    });

    it("retains context and the original cause for missing paths", async () => {
        const cause = Object.assign(new Error("missing"), { code: "ENOENT" });

        mocks.stat.mockRejectedValue(cause);
        await expect(collect("missing.wav")).rejects.toMatchObject({
            cause,
            message: expect.stringContaining("relative paths are read from"),
        });
    });

    it.each(["EACCES", "EIO"])(
        "preserves operational %s failures",
        async (code) => {
            const error = Object.assign(new Error("filesystem failure"), {
                code,
            });

            mocks.stat.mockRejectedValue(error);
            await expect(collect("source.wav")).rejects.toBe(error);
        }
    );
});
