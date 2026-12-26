import type { Track } from "@beets/common";
import { Factory } from "fishery";

const TrackFactory = Factory.define<Track>(() => ({
    ambience: [],
    bpm: 80,
    fadeOutDuration: 10,
    id: "test-track",
    key: "C",
    mode: "major",
    numMeasures: 4,
    sampleIds: [],
    samples: {},
    stationId: "test-station",
    swing: 0,
    title: "test-track",
    triggers: [],
}));

export { TrackFactory };
