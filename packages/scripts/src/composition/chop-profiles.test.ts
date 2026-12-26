import { describe, expect, it } from "vitest";
import type { ChopProfile } from "./chop-profiles.ts";
import { ChopProfiles } from "./chop-profiles.ts";

function requireProfile(genre: string): ChopProfile {
    const profile = ChopProfiles.forGenre(genre);

    if (profile == null) {
        throw new Error(`No profile for ${genre}`);
    }

    return profile;
}

describe("ChopProfiles", () => {
    it("has no profile for an unknown genre", () => {
        expect(ChopProfiles.forGenre("polka")).toBeUndefined();
    });

    it("covers a full bar of sixteenths", () => {
        ["boombap", "hip-hop"].forEach((genre) => {
            expect(requireProfile(genre).steps).toHaveLength(16);
        });
    });

    it("keeps every density band satisfiable", () => {
        ["boombap", "hip-hop"].forEach((genre) => {
            const profile = requireProfile(genre);

            expect(profile.minDensity).toBeLessThan(profile.maxDensity);
            expect(profile.maxDensity).toBeLessThanOrEqual(1);
        });
    });
});
