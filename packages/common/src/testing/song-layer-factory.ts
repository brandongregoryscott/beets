import { Factory } from "fishery";
import type { SongLayer } from "../types/song-layer.js";
import { isolateBuild } from "./isolate-build.js";
import { SongEventFactory } from "./song-event-factory.js";

const SongLayerFactory = Factory.define<SongLayer>(() => ({
    events: [SongEventFactory.build()],
    gain: 0.5,
    id: "drums",
    name: "Drums",
})).afterBuild(isolateBuild);

export { SongLayerFactory };
