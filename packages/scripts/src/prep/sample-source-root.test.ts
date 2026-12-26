import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleSourceRoot } from "./sample-source-root.ts";

describe("sampleSourceRoot", () => {
    it.each(["", "   "])("preserves the local default for %s", (configured) => {
        expect(sampleSourceRoot("/repo/packages/scripts", configured)).toBe(
            "/repo/packages/scripts/samples-src"
        );
    });

    it("accepts an absolute external directory", () => {
        expect(
            sampleSourceRoot("/repo/packages/scripts", "/audio/Source Library")
        ).toBe("/audio/Source Library");
    });

    it("resolves relative paths from the scripts package, independent of cwd", () => {
        expect(sampleSourceRoot("/repo/packages/scripts", "../../audio")).toBe(
            "/repo/audio"
        );
    });

    it("expands the home directory", () => {
        expect(
            sampleSourceRoot("/repo/packages/scripts", "~/Music/samples")
        ).toBe(join(homedir(), "Music/samples"));
    });
});
