import { describe, expect, it } from "vitest";
import { ApiIdentifiers } from "./api-identifiers.js";

describe("ApiIdentifiers", () => {
    it("counts Unicode code points and accepts the full persisted ID range", () => {
        expect(ApiIdentifiers.isSongId("😀".repeat(100))).toBe(true);
        expect(ApiIdentifiers.isSongId("😀".repeat(101))).toBe(false);
        expect(ApiIdentifiers.isSongId("a".repeat(100))).toBe(true);
        expect(ApiIdentifiers.isSongId("a".repeat(101))).toBe(false);
    });

    it.each(["", null, undefined, 123, ["track"]])(
        "rejects invalid Song ID input: %s",
        (input) => {
            expect(ApiIdentifiers.isSongId(input)).toBe(false);
        }
    );

    it("validates station IDs with the existing 64-character URL-safe contract", () => {
        for (const station of ["boombap", "lo-fi", "0", "a".repeat(64)]) {
            expect(ApiIdentifiers.isStationId(station)).toBe(true);
        }

        for (const station of [
            "",
            "-lofi",
            "LOFI",
            "雨",
            "lofi\n",
            "lofi\r",
            "a".repeat(65),
            ["lofi"],
            null,
        ]) {
            expect(ApiIdentifiers.isStationId(station)).toBe(false);
        }
    });
});
