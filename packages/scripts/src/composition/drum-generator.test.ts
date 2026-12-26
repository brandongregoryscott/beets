import type { DrumRole } from "@beets/common";
import { DrumRoles } from "@beets/common";
import { sumBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import type { GenreProfile, RoleProfile } from "./drum-profiles.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { DrumGenerator } from "./drum-generator.ts";
import { DrumProfiles } from "./drum-profiles.ts";

const BOOM_BAP = requireProfile("boombap");

const HIP_HOP = requireProfile("hip-hop");

function requireProfile(genre: string): GenreProfile {
    const profile = DrumProfiles.forGenre(genre);

    if (profile == null) {
        throw new Error(`No profile for ${genre}`);
    }

    return profile;
}

function roleProfile(profile: GenreProfile, role: DrumRole): RoleProfile {
    const found = DrumProfiles.forRole(profile, role);

    if (found == null) {
        throw new Error(`No profile for role ${role}`);
    }

    return found;
}

function generate(role: DrumRole, seed: number, steps = 16): string {
    return DrumGenerator.generate({
        profile: roleProfile(BOOM_BAP, role),
        random: new SeededRandom(seed),
        steps,
    });
}

function density(pattern: string): number {
    return [...pattern].filter((step) => step === "x").length / pattern.length;
}

describe("DrumGenerator", () => {
    describe("generate", () => {
        it("produces one character per step", () => {
            const result = generate(DrumRoles.Kick, 1, 16);

            expect(result).toHaveLength(16);
            expect(/^[x-]+$/.test(result)).toBe(true);
        });

        it("is deterministic for a seed", () => {
            const first = generate(DrumRoles.Kick, 42);
            const second = generate(DrumRoles.Kick, 42);

            expect(first).toBe(second);
        });

        it("produces different patterns for different seeds", () => {
            const patterns = new Set(
                Array.from({ length: 20 }, (_unused, index) =>
                    generate(DrumRoles.Kick, index + 1)
                )
            );

            expect(patterns.size).toBeGreaterThan(1);
        });

        it("keeps every role inside its density band", () => {
            const roles = [
                DrumRoles.Kick,
                DrumRoles.Snare,
                DrumRoles.ClosedHat,
                DrumRoles.OpenHat,
            ];

            roles.forEach((role) => {
                const profile = roleProfile(BOOM_BAP, role);

                Array.from({ length: 25 }, (_unused, index) => {
                    const pattern = generate(role, index + 1);
                    const value = density(pattern);

                    // Rounding to whole steps allows one step of slack
                    expect(value).toBeGreaterThanOrEqual(
                        profile.minDensity - 1 / 16
                    );
                    expect(value).toBeLessThanOrEqual(
                        profile.maxDensity + 1 / 16
                    );
                });
            });
        });

        it("almost always puts a boom-bap kick on the downbeat", () => {
            const onDownbeat = Array.from(
                { length: 40 },
                (_unused, index) => generate(DrumRoles.Kick, index + 1)[0]
            ).filter((step) => step === "x").length;

            // The profile gives step 0 a probability of 1.0
            expect(onDownbeat).toBe(40);
        });

        it("puts snares on the backbeat", () => {
            const patterns = Array.from({ length: 30 }, (_unused, index) =>
                generate(DrumRoles.Snare, index + 1)
            );
            const onFour = patterns.filter(
                (pattern) => pattern[4] === "x"
            ).length;
            const onTwelve = patterns.filter(
                (pattern) => pattern[12] === "x"
            ).length;

            expect(onFour).toBe(30);
            expect(onTwelve).toBe(30);
        });

        it("makes boom-bap hats sparser than hip-hop hats", () => {
            const average = (profile: GenreProfile): number =>
                sumBy(
                    Array.from({ length: 30 }, (_unused, index) =>
                        DrumGenerator.generate({
                            profile: roleProfile(profile, DrumRoles.ClosedHat),
                            random: new SeededRandom(index + 1),
                            steps: 16,
                        })
                    ),
                    (pattern) => density(pattern)
                ) / 30;

            expect(average(BOOM_BAP)).toBeLessThan(average(HIP_HOP));
        });

        it("fills longer patterns by repeating the bar", () => {
            const result = generate(DrumRoles.Snare, 7, 32);

            expect(result).toHaveLength(32);
            expect(result[4]).toBe("x");
            expect(result[20]).toBe("x");
        });
    });
});
