import type { SampleMetadata } from "../types/sample-metadata.js";

/** A rendered sample used by preparation, generation, and browser playback. */
type PreparedSample = {
    /** Relative staging path during prep; resolved audio URL for playback. */
    file: string;
    /** Library key for the current stage, either a source name or a database ID. */
    id: string;
    /** Source name retained for display and prep corrections. */
    name?: string;
} & SampleMetadata;

export type { PreparedSample };
export type {
    FitLabel,
    FitStrategy,
    SampleType,
} from "../types/sample-metadata.js";
