import type { Song, SongEvent } from "@beets/common";
import { sortBy } from "lodash-es";

type StepSelection = {
    bar: number;
    layerId: string;
    sampleId: string;
    step: number;
};

/** Grid selection rounds for display only; untouched events keep their timing. */
class SongSteps {
    static events(song: Song, parameter: StepSelection): SongEvent[] {
        const { bar, layerId, sampleId, step } = parameter;

        return (
            song.definition.layers
                .find((layer) => layer.id === layerId)
                ?.events.filter(
                    (event) =>
                        event.sampleId === sampleId &&
                        this.#step(event) === bar * 16 + step
                ) ?? []
        );
    }

    static patterns(events: SongEvent[], bar: number): Map<string, string> {
        const firstStep = bar * 16;
        const patterns = new Map<string, string[]>();

        for (const event of events) {
            const step = this.#step(event) - firstStep;

            if (step < 0 || step >= 16) {
                continue;
            }

            let pattern = patterns.get(event.sampleId);

            if (pattern == null) {
                pattern = Array<string>(16).fill("-");
                patterns.set(event.sampleId, pattern);
            }

            pattern[step] = "x";
        }

        return new Map(
            Array.from(patterns, ([sampleId, pattern]) => [
                sampleId,
                pattern.join(""),
            ])
        );
    }

    static toggle(song: Song, selection: StepSelection, eventId: string): Song {
        const { bar, layerId, sampleId, step } = selection;
        const atBeat = bar * 4 + step / 4;

        if (
            !Number.isSafeInteger(bar) ||
            bar < 0 ||
            !Number.isSafeInteger(step) ||
            step < 0 ||
            step >= 16 ||
            atBeat >= song.definition.lengthBeats
        ) {
            return song;
        }

        const selectedIds = new Set(
            this.events(song, selection).map((event) => event.id)
        );

        return {
            ...song,
            definition: {
                ...song.definition,
                layers: song.definition.layers.map((layer) => {
                    if (layer.id !== layerId) {
                        return layer;
                    }

                    if (selectedIds.size > 0) {
                        return {
                            ...layer,
                            events: layer.events.filter(
                                (event) => !selectedIds.has(event.id)
                            ),
                        };
                    }

                    const template = layer.events.find(
                        (event) => event.sampleId === sampleId
                    );
                    const event: SongEvent = {
                        atBeat,
                        durationSeconds: template?.durationSeconds,
                        fadeInSeconds: template?.fadeInSeconds ?? 0,
                        fadeOutSeconds: template?.fadeOutSeconds ?? 0.012,
                        id: eventId,
                        offsetSeconds: template?.offsetSeconds ?? 0,
                        playbackRate: template?.playbackRate ?? 1,
                        sampleId,
                        velocity: template?.velocity ?? 0.8,
                    };

                    return {
                        ...layer,
                        events: sortBy(
                            [...layer.events, event],
                            (left) => left.atBeat
                        ),
                    };
                }),
            },
        };
    }

    static #step(event: SongEvent): number {
        return Math.round(event.atBeat * 4);
    }
}

export { SongSteps };
