import type { CompiledTrack } from "@beets/common";
import { compileTrack } from "@beets/common";
import { Factory } from "fishery";
import { TrackFactory } from "./track-factory";

const CompiledTrackFactory = Factory.define<CompiledTrack>(({ params }) =>
    compileTrack(TrackFactory.build(params))
);

export { CompiledTrackFactory };
