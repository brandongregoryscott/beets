import { sortBy } from "lodash-es";
import { describe, expect, it } from "vitest";
import type { ChopProfile } from "./chop-profiles.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";
import { ChopGenerator } from "./chop-generator.ts";
import { ChopProfiles } from "./chop-profiles.ts";

const BOOM_BAP = requireProfile("boombap");

const HIP_HOP = requireProfile("hip-hop");

function requireProfile(genre: string): ChopProfile {
    const profile = ChopProfiles.forGenre(genre);

    if (profile == null) {
        throw new Error(`No profile for ${genre}`);
    }

    return profile;
}

function generate(
    seed: number,
    sliceCount = 8,
    profile: ChopProfile = BOOM_BAP,
    steps = 16
) {
    return ChopGenerator.generate({
        profile,
        random: new SeededRandom(seed),
        sliceCount,
        steps,
    });
}

/** Fraction of hits that play the slice naturally belonging to their step. */
function faithfulRate(seeds: number[]): number {
    const hits = seeds.flatMap((seed) => generate(seed));
    const faithful = hits.filter(
        (hit) => hit.slice === ChopGenerator.naturalSlice(hit.step, 16, 8)
    );

    return faithful.length / hits.length;
}

describe("ChopGenerator and ChopProfiles", () => {
    describe("ChopGenerator", () => {
        describe("generate", () => {
            it("is deterministic for a seed", () => {
                expect(generate(42)).toEqual(generate(42));
            });

            it("produces different sequences for different seeds", () => {
                const sequences = new Set(
                    Array.from({ length: 20 }, (_unused, index) =>
                        JSON.stringify(generate(index + 1))
                    )
                );

                expect(sequences.size).toBeGreaterThan(10);
            });

            it("emits at most one hit per step, in step order", () => {
                const hits = generate(7);
                const steps = hits.map((hit) => hit.step);

                expect(new Set(steps).size).toBe(steps.length);
                expect(sortBy([...steps])).toEqual(steps);
            });

            it("keeps every slice index inside the source", () => {
                const hits = Array.from({ length: 30 }, (_unused, index) =>
                    generate(index + 1, 4)
                ).flat();

                expect(
                    hits.every((hit) => hit.slice >= 0 && hit.slice < 4)
                ).toBe(true);
            });

            it("stays inside the profile's density band", () => {
                Array.from(
                    { length: 40 },
                    (_unused, index) => index + 1
                ).forEach((seed) => {
                    const density = generate(seed).length / 16;

                    expect(density).toBeGreaterThanOrEqual(BOOM_BAP.minDensity);
                    expect(density).toBeLessThanOrEqual(BOOM_BAP.maxDensity);
                });
            });

            it("mostly plays the slice that belongs at each step", () => {
                // Faithfulness is a per-step probability, and a stray pick can
                // still land on the natural slice, so this is a band not a value.
                const rate = faithfulRate(
                    Array.from({ length: 40 }, (_unused, index) => index + 1)
                );

                expect(rate).toBeGreaterThan(0.6);
                expect(rate).toBeLessThan(0.95);
            });

            it("strays further for a less faithful genre", () => {
                // Averaged over many seeds: on any single bar the two genres can
                // easily agree, since a stray pick often lands on the natural
                // slice anyway.
                const seeds = Array.from(
                    { length: 60 },
                    (_unused, index) => index + 1
                );

                const natural = (profile: ChopProfile): number => {
                    const hits = seeds.flatMap((seed) =>
                        generate(seed, 8, profile, 32)
                    );

                    return (
                        hits.filter(
                            (hit) =>
                                hit.slice ===
                                ChopGenerator.naturalSlice(hit.step, 32, 8)
                        ).length / hits.length
                    );
                };

                expect(natural(HIP_HOP)).toBeLessThan(natural(BOOM_BAP));
            });

            it("repeats a slice sometimes, which is what makes it a chop", () => {
                const repeats = Array.from({ length: 40 }, (_unused, index) =>
                    generate(index + 1)
                ).filter((hits) =>
                    hits.some(
                        (hit, index) =>
                            index > 0 && hit.slice === hits[index - 1].slice
                    )
                );

                expect(repeats.length).toBeGreaterThan(0);
            });

            it("returns nothing for a source with no slices", () => {
                expect(generate(1, 0)).toEqual([]);
            });

            it("returns nothing when asked for no steps", () => {
                expect(generate(1, 8, BOOM_BAP, 0)).toEqual([]);
            });

            it("fills a multi-bar request by repeating the profile's bar", () => {
                const hits = generate(3, 8, BOOM_BAP, 32);

                expect(hits.some((hit) => hit.step >= 16)).toBe(true);
            });
        });

        describe("naturalSlice", () => {
            it("spreads slices evenly across the bar", () => {
                expect(ChopGenerator.naturalSlice(0, 16, 4)).toBe(0);
                expect(ChopGenerator.naturalSlice(4, 16, 4)).toBe(1);
                expect(ChopGenerator.naturalSlice(8, 16, 4)).toBe(2);
                expect(ChopGenerator.naturalSlice(12, 16, 4)).toBe(3);
            });

            it("never runs past the last slice", () => {
                expect(ChopGenerator.naturalSlice(16, 16, 4)).toBe(3);
            });
        });
    });

    describe("ChopProfiles", () => {
        it("exposes the genres it knows", () => {
            expect(ChopProfiles.names).toEqual(["boombap", "hip-hop"]);
        });

        it("has no profile for an unknown genre", () => {
            expect(ChopProfiles.forGenre("polka")).toBeUndefined();
        });

        it("covers a full bar of sixteenths", () => {
            ChopProfiles.names.forEach((genre) => {
                expect(requireProfile(genre).steps).toHaveLength(16);
            });
        });

        it("keeps every density band satisfiable", () => {
            ChopProfiles.names.forEach((genre) => {
                const profile = requireProfile(genre);

                expect(profile.minDensity).toBeLessThan(profile.maxDensity);
                expect(profile.maxDensity).toBeLessThanOrEqual(1);
            });
        });
    });
});
