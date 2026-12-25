import { describe, expect, it } from "vitest";
import { getPlaybackPresentation } from "./playback-presentation";

const startedAtMs = new Date(2026, 10, 27, 13, 0, 0).getTime();

const position = {
    currentTrack: { durationSeconds: 120, fadeOutDuration: 20 },
    durationSeconds: 120,
    nowMs: startedAtMs + 30_000,
    offsetSeconds: 30,
};

describe("PlaybackPresentation", () => {
    it("uses one position snapshot for progress, fade and debug timestamps", () => {
        const view = getPlaybackPresentation(position);

        expect(view).toMatchObject({
            durationLabel: "02:00",
            elapsedLabel: "00:30",
            endsAt: "01:02:00 PM",
            fadeStartsAt: "01:01:40 PM",
            nowFormatted: "01:00:30 PM",
            progressPercent: 25,
            startedAt: "01:00:00 PM",
            trackLengthSeconds: 120,
        });
        expect(view.fadePointPercent).toBeCloseTo(83.333333);
    });

    it("shows an empty timeline without a fade marker before a track is available", () => {
        const view = getPlaybackPresentation({
            currentTrack: null,
            durationSeconds: 0,
            nowMs: startedAtMs,
            offsetSeconds: 0,
        });

        expect(view).toMatchObject({
            durationLabel: "00:00",
            elapsedLabel: "00:00",
            fadePointPercent: 100,
            progressPercent: 0,
            trackLengthSeconds: 0,
        });
        expect(view.startedAt).toBe(view.endsAt);
    });

    it.each([
        { durationSeconds: 0, offsetSeconds: 0, percent: 0 },
        { durationSeconds: 0.5, offsetSeconds: 0.25, percent: 0 },
        { durationSeconds: 120, offsetSeconds: -1, percent: 0 },
        { durationSeconds: 120, offsetSeconds: 120, percent: 100 },
        { durationSeconds: 120, offsetSeconds: 150, percent: 100 },
    ])(
        "bounds progress for duration $durationSeconds and offset $offsetSeconds",
        ({ durationSeconds, offsetSeconds, percent }) => {
            expect(
                getPlaybackPresentation({
                    ...position,
                    durationSeconds,
                    offsetSeconds,
                }).progressPercent
            ).toBe(percent);
        }
    );

    it.each([
        { expected: 100, fadeOutDuration: 0 },
        { expected: 0, fadeOutDuration: 120 },
    ])(
        "places the fade marker for a $fadeOutDuration second fade",
        ({ expected, fadeOutDuration }) => {
            expect(
                getPlaybackPresentation({
                    ...position,
                    currentTrack: { ...position.currentTrack, fadeOutDuration },
                }).fadePointPercent
            ).toBe(expected);
        }
    );

    it("advances display progress only when the supplied clock advances", () => {
        const before = getPlaybackPresentation(position);
        const after = getPlaybackPresentation({
            ...position,
            nowMs: position.nowMs + 30_000,
            offsetSeconds: 60,
        });

        expect(after.progressPercent).toBe(50);
        expect(after.startedAt).toBe(before.startedAt);
        expect(after.endsAt).toBe(before.endsAt);
        expect(after.fadeStartsAt).toBe(before.fadeStartsAt);
        expect(position.offsetSeconds).toBe(30);
    });
});
