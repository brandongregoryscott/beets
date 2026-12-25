import { Factory } from "fishery";
import type { PreparedSample } from "../playback/prepared-sample.js";
import { isolateBuild } from "./isolate-build.js";
import { SampleMetadataFactory } from "./sample-metadata-factory.js";

const PreparedSampleFactory = Factory.define<PreparedSample>(() => ({
    ...SampleMetadataFactory.build(),
    file: "test/x.mp3",
    id: "test/x",
})).afterBuild(isolateBuild);

export { PreparedSampleFactory };
