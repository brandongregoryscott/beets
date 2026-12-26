import { describe, beforeEach, expect, it, vi } from "vitest";
import { Rubberband } from "./rubberband.ts";

const mocks = vi.hoisted(() => ({ run: vi.fn() }));

vi.mock("node:child_process", () => ({
    execFile: Object.assign(vi.fn(), {
        [Symbol.for("nodejs.util.promisify.custom")]: mocks.run,
    }),
}));

describe("Rubberband", () => {
    beforeEach(() => {
        mocks.run.mockReset();
    });

    describe(".require", () => {
        it("keeps non-installation failures from tool probes intact", async () => {
            const failure = Object.assign(new Error("not executable"), {
                code: "EACCES",
                stderr: "execution denied",
            });

            mocks.run.mockRejectedValue(failure);
            await expect(Rubberband.require()).rejects.toBe(failure);
        });

        it("adds an installation hint only for missing executables", async () => {
            const cause = Object.assign(new Error("missing binary"), {
                code: "ENOENT",
            });

            mocks.run.mockRejectedValue(cause);
            await expect(Rubberband.require()).rejects.toMatchObject({
                cause,
                message: expect.stringContaining("not found"),
            });
        });
    });
});
