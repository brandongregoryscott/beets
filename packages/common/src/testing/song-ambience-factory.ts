import { Factory } from "fishery";
import type { SongDefinition } from "../types/song-definition.js";

const SongAmbienceFactory = Factory.define<SongDefinition["ambience"][number]>(
    () => ({ fadeSeconds: 0.1, gain: 0.2, sampleId: "sample000000001" })
);

export { SongAmbienceFactory };
