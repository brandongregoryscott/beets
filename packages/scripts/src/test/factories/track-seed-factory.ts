import { Factory } from "fishery";
import type { TrackSeed } from "../../types/index.ts";

const TrackSeedFactory = Factory.define<TrackSeed>(() => ({
    bpm: 80,
    chords: [1, 6, 4, 5],
    energy: 0.7,
    id: "test-params",
    key: 1,
    mode: 1,
    valence: 0.6,
}));

export { TrackSeedFactory };
