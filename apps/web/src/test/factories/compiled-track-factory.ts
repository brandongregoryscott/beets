import type { CompiledTrack } from "@beets/common";
import { TrackCompiler } from "@beets/common";
import { Factory } from "fishery";
import { TrackFactory } from "./track-factory";

const CompiledTrackFactory = Factory.define<CompiledTrack>(({ params }) =>
    TrackCompiler.compile(TrackFactory.build(params))
);

export { CompiledTrackFactory };
