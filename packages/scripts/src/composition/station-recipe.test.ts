import { set, unset } from "lodash-es";
import { describe, expect, it } from "vitest";
import type { StationConfig } from "../types/index.ts";
import { StationRecipe } from "./station-recipe.ts";

function recipe(): StationConfig {
    return {
        arrangement: { intro: 0, measures: { max: 8, min: 4 }, outro: 0 },
        bpm: 90,
        fadeOutDuration: 4,
        id: "test",
        layers: {
            bass: { patterns: ["x---"], rootPitch: "C" },
            drums: { genre: "boombap", roles: ["kick"] },
        },
        name: "Test",
        repitchTolerance: 0.04,
        sections: {
            arc: ["full"],
            bars: 4,
            kinds: { full: { layers: ["drums", "bass"] } },
        },
        seeds: {
            energy: { max: 0.9, min: 0.3 },
            keys: ["C major"],
            modes: { dorian: 1 },
            progressions: [{ degrees: [1, 4] }],
            valence: { max: 0.9, min: 0.3 },
        },
    };
}

describe("StationRecipe", () => {
    it("accepts a complete recipe", () => {
        expect(StationRecipe.parse(recipe())).toEqual(recipe());
    });

    it.each([
        ["layers.drums.genre", "polka"],
        ["layers.drums.roles", ["cowbell"]],
        ["layers.drums.swing", 12],
        ["layers.bass.patterns", ["x--q"]],
        ["layers.bass.patterns", []],
        ["layers.bass.rootPitch", "H"],
        ["layers.bass.subdiv", "16"],
        ["arrangement.measures.min", 9],
        ["sections.arc", ["full", "outro"]],
        ["sections.kinds.full.layers", ["drum"]],
        ["seeds.keys", ["C ionian"]],
        ["seeds.modes", { dorain: 1 }],
        ["seeds.progressions[0].degrees", [8]],
    ])("names %s when it is %j", (path, value) => {
        const input = set(recipe(), path, value);

        expect(() => StationRecipe.parse(input)).toThrow(
            `recipe.${path.replace(".min", "")}`
        );
    });

    it("rejects misspelled and missing fields", () => {
        const misspelled = set(recipe(), "layers.drums.humanise", 0.1);
        const missing = recipe();

        unset(missing, "bpm");

        expect(() => StationRecipe.parse(misspelled)).toThrow(
            'recipe.layers.drums has unknown field "humanise"'
        );
        expect(() => StationRecipe.parse(missing)).toThrow(
            "recipe.bpm is missing"
        );
    });
});
