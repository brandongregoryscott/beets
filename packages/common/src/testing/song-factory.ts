import { Factory } from "fishery";
import type { Song } from "../types/song.js";
import { isolateBuild } from "./isolate-build.js";
import { SongDefinitionFactory } from "./song-definition-factory.js";

const SongFactory = Factory.define<Song>(() => ({
    definition: SongDefinitionFactory.build(),
    id: "song00000000001",
    title: "Fresh song",
})).afterBuild(isolateBuild);

export { SongFactory };
