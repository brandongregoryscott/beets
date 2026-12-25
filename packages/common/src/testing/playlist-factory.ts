import { Factory } from "fishery";
import type { Playlist } from "../types/playlist.js";
import { isolateBuild } from "./isolate-build.js";

const PlaylistFactory = Factory.define<Playlist>(() => ({
    id: "playlist0000001",
    name: "Test playlist",
    songIds: ["song00000000001", "song00000000002", "song00000000001"],
})).afterBuild(isolateBuild);

export { PlaylistFactory };
