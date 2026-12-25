import type { PreparedSample } from "@beets/common";

/** Low fit confidence needs listening, not automatic acceptance. */
function needsSampleReview(sample: PreparedSample): boolean {
    return sample.fitConfidence < 0.5;
}

// eslint-disable-next-line collation/export-matches-filename
export { needsSampleReview };
