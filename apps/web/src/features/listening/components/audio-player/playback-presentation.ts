import type { CompiledTrack } from "@beets/common";
import { clamp } from "lodash-es";
import { DateUtils } from "@/utilities/date-utils";

type PresentationPosition = {
    currentTrack: null | Pick<
        CompiledTrack,
        "durationSeconds" | "fadeOutDuration"
    >;
    durationSeconds: number;
    nowMs: number;
    offsetSeconds: number;
};

type PlaybackPresentation = ReturnType<typeof getPlaybackPresentation>;

const MILLISECONDS_PER_SECOND = 1000;

/** Derive display values from the selected clock; never advance or pause it. */
function getPlaybackPresentation(parameter: PresentationPosition) {
    const { currentTrack, durationSeconds, nowMs, offsetSeconds } = parameter;

    const trackLengthSeconds = currentTrack?.durationSeconds ?? 0;
    const fadeOutDuration = currentTrack?.fadeOutDuration ?? 0;
    const startedAtMs = nowMs - offsetSeconds * MILLISECONDS_PER_SECOND;
    const fadeStartsAtMs =
        startedAtMs +
        (trackLengthSeconds - fadeOutDuration) * MILLISECONDS_PER_SECOND;
    const endsAtMs = startedAtMs + trackLengthSeconds * MILLISECONDS_PER_SECOND;
    const progress =
        durationSeconds < 1 ? 0 : clamp(offsetSeconds / durationSeconds, 0, 1);

    return {
        durationLabel: DateUtils.formatTime(durationSeconds),
        elapsedLabel: DateUtils.formatTime(offsetSeconds),
        endsAt: DateUtils.formatDebugTimestamp(endsAtMs),
        fadePointPercent:
            trackLengthSeconds > 0
                ? ((trackLengthSeconds - fadeOutDuration) /
                      trackLengthSeconds) *
                  100
                : 100,
        fadeStartsAt: DateUtils.formatDebugTimestamp(fadeStartsAtMs),
        nowFormatted: DateUtils.formatDebugTimestamp(nowMs),
        progressPercent: progress * 100,
        startedAt: DateUtils.formatDebugTimestamp(startedAtMs),
        trackLengthSeconds,
    };
}

export { getPlaybackPresentation };
export type { PlaybackPresentation };
