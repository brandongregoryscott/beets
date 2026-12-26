import { Factory } from "fishery";
import type { SongDefinition } from "../types/song-definition.js";
import { isolateBuild } from "./isolate-build.js";
import { SongLayerFactory } from "./song-layer-factory.js";

const SongDefinitionFactory = Factory.define<SongDefinition>(() => ({
    ambience: [],
    beatsPerBar: 4,
    bpm: 90,
    fadeOutSeconds: 1,
    key: "C",
    layers: [SongLayerFactory.build()],
    lengthBeats: 8,
    mode: "minor",
    schemaVersion: 1,
    sections: [],
})).afterBuild(isolateBuild);

export { SongDefinitionFactory };
