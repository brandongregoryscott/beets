import { Factory } from "fishery";
import type { SongEvent } from "../types/song-event.js";

const SongEventFactory = Factory.define<SongEvent>(() => ({
    atBeat: 0,
    fadeInSeconds: 0,
    fadeOutSeconds: 0.012,
    id: "event-1",
    offsetSeconds: 0,
    playbackRate: 1,
    sampleId: "sample000000001",
    velocity: 0.8,
}));

export { SongEventFactory };
