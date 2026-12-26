import type { SampleMetadata } from "../types/sample-metadata.js";

type FitLabel = SampleMetadata["fit"];

type FitStrategy = SampleMetadata["fitStrategy"];

/** A rendered sample used by preparation, generation, and browser playback. */
type PreparedSample = {
    /** Relative staging path during prep; resolved audio URL for playback. */
    file: string;
    /** Library key for the current stage, either a source name or a database ID. */
    id: string;
    /** Source name retained for display and prep corrections. */
    name?: string;
} & SampleMetadata;

export type { FitLabel, FitStrategy, PreparedSample };
export type { SampleType } from "../types/sample-metadata.js";
