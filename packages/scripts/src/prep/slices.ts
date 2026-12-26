import type { FitStrategy } from "@beets/common";
import { sortBy, uniq } from "lodash-es";
import { BarFit } from "../dsp/bar-fit.ts";

type SnapOptions = {
    /** Rendered seconds that actually contain sound */
    audibleSeconds: number;

    /** Station tempo, since slices snap to its sixteenths */
    bpm: number;

    /** Onset times as measured on the source */
    onsets: number[];

    /** Source seconds to rendered seconds */
    scale: number;
};

type ScaleOptions = {
    /** Source length */
    duration: number;

    strategy: FitStrategy;

    /** Rendered length, or null when the length was not fitted */
    targetDuration: null | number;
};

type AudibleOptions = {
    /** Source length */
    duration: number;

    /** Rendered length */
    rendered: number;

    scale: number;

    /** Trailing near-silence in the source */
    tailSeconds: number;
};

/** Turns detected onsets into the slice table a chop layer plays from. */
class Slices {
    /**
     * Rendered seconds that contain sound, excluding padding and a decaying
     * tail.
     */
    static audibleSeconds(options: AudibleOptions): number {
        const { duration, rendered, scale, tailSeconds } = options;

        return Math.max(
            0,
            Math.min(duration * scale, rendered) - tailSeconds * scale
        );
    }

    /**
     * Source seconds to rendered seconds. Only a stretch moves onsets; trimming
     * and padding do not.
     */
    static scaleFor(options: ScaleOptions): number {
        const { duration, strategy, targetDuration } = options;

        if (strategy !== "stretch" || targetDuration == null || duration <= 0) {
            return 1;
        }

        return targetDuration / duration;
    }

    /** Onsets scaled into rendered time and moved to the nearest sixteenth. */
    static snap(options: SnapOptions): number[] {
        const { audibleSeconds, bpm, onsets, scale } = options;
        const sixteenth = BarFit.barDuration(bpm) / 16;
        const snapped = onsets.map(
            (onset) =>
                Math.round(
                    Math.round((onset * scale) / sixteenth) * sixteenth * 1e6
                ) / 1e6
        );

        // The first transient sits at sample zero, where peak-picking cannot
        // see it, so slice zero is always added explicitly.
        return sortBy(
            uniq([0, ...snapped]).filter((slice) => slice < audibleSeconds)
        );
    }
}

export { Slices };
