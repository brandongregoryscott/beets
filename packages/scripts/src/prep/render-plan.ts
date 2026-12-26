import type { FitStrategy } from "@beets/common";

type RenderPlan = {
    /** ffmpeg -af chain, applied in order */
    filters: string[];

    /** Exact rendered length in seconds, or null when length is not fitted */
    targetDuration: null | number;
};

type RenderPlanOptions = {
    /** Source length in seconds */
    duration: number;

    /** Decibels to attenuate ambience by, or null for none. */
    gainDb: null | number;

    /** Level the sound to a common loudness; ambience keeps its own level */
    loudnorm: boolean;

    strategy: FitStrategy;

    /** Trailing near-silence in seconds, used when trimming a one-shot tail */
    tailSeconds: number;

    /** Exact length to hit, from bars x barDuration; null for loop/trim-fade */
    targetDuration: null | number;
};

type AmbienceGainOptions = {
    /** Measured integrated loudness, LUFS; null when it could not be measured */
    lufs: null | number;

    /** Measured true peak, dBTP */
    truePeak: number;
};

const EDGE_FADE_SECONDS = 0.005;

const RENDER_RATE = 48000;

// Typical textures measure -21 to -25 LUFS.
const TARGET_LUFS = -24;

/**
 * Highest true peak a bed may reach, dBTP. Catches clipped beds that measure
 * quiet overall.
 */
const CEILING_DBTP = -3;

/**
 * Turns a fit decision into an ffmpeg filter chain. Input is already stretched.
 */
class RenderPlanner {
    /**
     * Decibels to turn a bed down by, never positive. Only attenuates; loudnorm
     * would also boost quiet beds into a roar.
     */
    static ambienceGain(options: AmbienceGainOptions): number {
        const { lufs, truePeak } = options;

        // Too short to measure, so leave it alone.
        if (lufs == null) {
            return 0;
        }

        const forLoudness = TARGET_LUFS - lufs;
        const forPeak = CEILING_DBTP - truePeak;

        // One decimal keeps the filter string and manifest readable.
        return Math.round(Math.min(0, forLoudness, forPeak) * 10) / 10;
    }

    static build(options: RenderPlanOptions): RenderPlan {
        const {
            duration,
            gainDb,
            loudnorm,
            strategy,
            tailSeconds,
            targetDuration,
        } = options;

        const filters: string[] = [];
        let renderedDuration = duration;

        if (strategy === "trim-fade") {
            // Drop the silent tail, then fade what is left so it cannot click.
            renderedDuration = Math.min(
                duration,
                Math.max(0.01, duration - tailSeconds)
            );
            filters.push(`atrim=end=${round(renderedDuration)}`);
        }

        if (loudnorm) {
            filters.push("loudnorm=I=-16:TP=-1.5:LRA=11");
        }

        // Takes loudnorm's place; the two are alternative ways to set a level.
        if (gainDb != null && gainDb !== 0) {
            filters.push(`volume=${gainDb.toFixed(1)}dB`);
        }

        // Resample AFTER loudnorm, never before: loudnorm resamples its output
        // to 192kHz, so a sample-count trim placed after it counts at the wrong
        // rate and lands at a quarter of the intended length.
        filters.push(`aresample=${String(RENDER_RATE)}`);

        // Enforce the exact length last, so nothing above can drift it.
        if (targetDuration != null) {
            const samples = Math.round(targetDuration * RENDER_RATE);

            filters.push(`apad=whole_len=${samples}`);
            filters.push(`atrim=end_sample=${samples}`);
            renderedDuration = samples / RENDER_RATE;
        }

        // Fades would dip the seam of a free-looping sound.
        if (strategy !== "loop") {
            filters.push(...edgeFades(renderedDuration));
        }

        return { filters, targetDuration };
    }
}

function edgeFades(duration: number): string[] {
    const fadeDuration = Math.min(EDGE_FADE_SECONDS, duration / 2);
    const fadeOutStart = Math.max(0, duration - fadeDuration);

    return [
        `afade=t=in:st=0:d=${round(fadeDuration)}`,
        `afade=t=out:st=${round(fadeOutStart)}:d=${round(fadeDuration)}`,
    ];
}

function round(value: number): string {
    return value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

export { RenderPlanner };
export type { RenderPlan };
