import type { PreparedSample } from "@beets/common";
import { PreparedSampleFactory } from "@beets/common/testing";
import type { StationConfig } from "../types/index.ts";
import { MusicTheory } from "../composition/music-theory.ts";
import { TrackSeedFactory } from "./factories/index.ts";

class ProductionFixture {
    static build() {
        const context = MusicTheory.resolve(TrackSeedFactory.build());
        const station: StationConfig = {
            arrangement: { intro: 0, measures: { max: 8, min: 8 }, outro: 0 },
            bpm: 90,
            fadeOutDuration: 4,
            id: "test",
            layers: {
                bass: { patterns: ["x---------------"] },
                chops: { genre: "boombap" },
                drums: { genre: "boombap", roles: ["kick"] },
                fx: { onSection: 1, perBar: 1 },
                loops: {},
            },
            name: "Test",
            repitchTolerance: 0.1,
            sections: {
                arc: ["rest", "full"],
                bars: 4,
                kinds: {
                    full: { layers: ["bass", "chops", "drums", "fx", "loops"] },
                    rest: { layers: [] },
                },
            },
        };
        const entries: PreparedSample[] = ["a", "b"].flatMap((suffix) => [
            PreparedSampleFactory.build({
                group: "bass",
                id: `test/bass/${suffix}`,
                pitch: "C",
            }),
            PreparedSampleFactory.build({
                group: "fx",
                id: `test/fx/${suffix}`,
            }),
            PreparedSampleFactory.build({
                id: `test/drums/${suffix}`,
                role: "kick",
            }),
            PreparedSampleFactory.build({
                duration: 2,
                id: `test/chops/${suffix}`,
                slices: [0, 0.5, 1, 1.5],
                type: "chop-source",
            }),
            PreparedSampleFactory.build({
                bars: 2,
                id: `test/loops/${suffix}`,
                key: context.tonic,
                mode: context.mode,
                type: "loop",
            }),
        ]);
        const library = Object.fromEntries(
            entries.map((sample) => [sample.id, sample])
        );

        return { context, library, station };
    }
}

export { ProductionFixture };
