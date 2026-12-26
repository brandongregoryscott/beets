import { clamp, isEmpty } from "lodash-es";
import type { StationSections } from "../types/index.ts";

type Section = {
    /** Bars this section runs for; the last one may be short */
    bars: number;

    /** Which layers play here */
    layers: string[];

    /** Name from the recipe's arc, retained in the generated Song's sections. */
    name: string;

    /** Bars from the start of the music, not of the track */
    startMeasure: number;
};

type ProgressOptions = {
    bpm: number;

    /** Bars of silence before the music */
    introBars: number;

    /** Bars of music the sections cover */
    mainLength: number;

    positionSeconds: number;
};

type StartOptions = {
    bpm: number;

    /** Bars of silence before the music */
    introBars: number;

    section: Section;
};

type BuildOptions = {
    /** Bars of music to cover */
    mainLength: number;

    sections: StationSections | undefined;
};

/** Used when a station declares no sections: everything plays throughout. */
const EVERY_LAYER = ["ambience", "bass", "chops", "drums", "fx", "loops"];

/**
 * Divides a track into sections, stretching the station's arc to fit its
 * length.
 */
class SectionPlan {
    static build(options: BuildOptions): Section[] {
        const { mainLength, sections } = options;

        if (sections == null || mainLength <= 0) {
            return [
                {
                    bars: mainLength,
                    layers: EVERY_LAYER,
                    name: "full",
                    startMeasure: 0,
                },
            ];
        }

        const bars = Math.max(1, sections.bars);
        const count = Math.max(1, Math.ceil(mainLength / bars));
        const names = SectionPlan.stretch(sections.arc, count);

        return names.map((name, index) => {
            const startMeasure = index * bars;

            return {
                bars: Math.min(bars, mainLength - startMeasure),
                layers: sections.kinds[name]?.layers ?? EVERY_LAYER,
                name,
                startMeasure,
            };
        });
    }

    /**
     * How far through the music a playhead sits, 0-1, excluding the silent
     * intro.
     */
    static progressFor(options: ProgressOptions): number {
        const { bpm, introBars, mainLength, positionSeconds } = options;

        if (bpm <= 0 || mainLength <= 0) {
            return 0;
        }

        const secondsPerBar = (4 / bpm) * 60;
        const elapsedBars = positionSeconds / secondsPerBar - introBars;

        return clamp(elapsedBars / mainLength, 0, 1);
    }

    /** Seconds into a track where a section begins, including the intro. */
    static startSecondsFor(options: StartOptions): number {
        const { bpm, introBars, section } = options;

        if (bpm <= 0) {
            return 0;
        }

        const secondsPerBar = (4 / bpm) * 60;

        return (introBars + section.startMeasure) * secondsPerBar;
    }

    /**
     * Fits an arc to a number of sections by repeating or dropping the middle;
     * the first and last always survive.
     */
    static stretch(arc: string[], count: number): string[] {
        if (isEmpty(arc)) {
            return Array.from({ length: count }, () => "full");
        }

        if (count <= arc.length) {
            const [first] = arc;
            const last = arc[arc.length - 1];
            const middle = arc.slice(1, -1).slice(0, Math.max(0, count - 2));

            return [first, ...middle, ...(count > 1 ? [last] : [])].slice(
                0,
                count
            );
        }

        const [first] = arc;
        const last = arc[arc.length - 1];
        const middle = arc.slice(1, -1);
        const filler = isEmpty(middle)
            ? Array.from({ length: count - 2 }, () => first)
            : Array.from(
                  { length: count - 2 },
                  (_unused, index) => middle[index % middle.length]
              );

        return [first, ...filler, last];
    }
}

export { SectionPlan };
export type { Section };
