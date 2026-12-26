import type { SampleMetadata } from "./sample-metadata.js";

/** API-relative audio path, never embedded in a Song or tied to PocketBase's origin. */
type Sample = {
    audioUrl: string;
    id: string;
    metadata: SampleMetadata;
    name: string;
};

export type { Sample };
