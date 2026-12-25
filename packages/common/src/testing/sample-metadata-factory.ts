import { Factory } from "fishery";
import type { SampleMetadata } from "../types/sample-metadata.js";
import { isolateBuild } from "./isolate-build.js";

const SampleMetadataFactory = Factory.define<SampleMetadata>(() => ({
    bars: null,
    duration: 0.5,
    fit: "one-shot",
    fitConfidence: 1,
    fitStrategy: "trim-fade",
    key: null,
    keyConfidence: 0,
    mode: null,
    tags: [],
    type: "one-shot",
})).afterBuild(isolateBuild);

export { SampleMetadataFactory };
