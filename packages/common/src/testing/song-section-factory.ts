import { Factory } from "fishery";
import type { SongDefinition } from "../types/song-definition.js";

const SongSectionFactory = Factory.define<SongDefinition["sections"][number]>(
    () => ({ id: "intro", lengthBeats: 8, name: "Intro", startBeat: 0 })
);

export { SongSectionFactory };
