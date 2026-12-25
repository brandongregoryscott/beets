import { Factory } from "fishery";
import type { Sample } from "../types/sample.js";
import { ApiRoutes } from "../api-routes.js";
import { isolateBuild } from "./isolate-build.js";
import { SampleMetadataFactory } from "./sample-metadata-factory.js";

const SampleFactory = Factory.define<Sample>(({ params }) => ({
    audioUrl: ApiRoutes.sampleAudio(params.id ?? "sample000000001"),
    id: "sample000000001",
    metadata: SampleMetadataFactory.build({ role: "kick" }),
    name: "test/drums/kick",
})).afterBuild(isolateBuild);

export { SampleFactory };
