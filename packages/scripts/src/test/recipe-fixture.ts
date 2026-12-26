import type { StationConfig } from "../types/station.ts";

function recipeFixture(): StationConfig {
    return {
        arrangement: { intro: 2, measures: { max: 8, min: 8 }, outro: 0 },
        bpm: 60,
        fadeOutDuration: 1,
        id: "test",
        layers: { bass: { patterns: ["x---"] }, drums: { genre: "boombap" } },
        name: "Test",
        repitchTolerance: 0,
    };
}

export { recipeFixture };
