import { isEmpty } from "lodash-es";
import type { StationConfig, StationSections } from "../types/index.ts";
import type { TheoryContext } from "./music-theory.ts";
import { SeededRandom } from "../utilities/seeded-random.ts";

type ArrangementPlan = {
    /** Measures of silence before the music; normally 0 */
    introLength: number;

    /** Measures of music */
    mainLength: number;

    /** Total measures, intro and outro included */
    numMeasures: number;

    /** Measures after the music; silent, so normally 0 */
    outroLength: number;
};

type PlanOptions = {
    arrangement: StationConfig["arrangement"];

    /** Chord progression length, so the main part ends on a whole cycle */
    progressionLength: number;

    /** Seeded, so the same track is always the same length */
    seed: number;
};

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

type SectionOptions = {
    /** Bars of music to cover */
    mainLength: number;

    sections: StationSections | undefined;
};

/** Used when a station declares no sections: everything plays throughout. */
const EVERY_LAYER = ["ambience", "bass", "chops", "drums", "fx", "loops"];

/** Plans how long a track runs and which layers play in each part of it. */
class Arrangement {
    /** Divides a track into sections, stretching the station's arc to fit. */
    static buildSections(options: SectionOptions): Section[] {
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
        const names = Arrangement.stretchSections(sections.arc, count);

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

    static forContext(
        context: TheoryContext,
        station: StationConfig
    ): ArrangementPlan {
        return Arrangement.plan({
            arrangement: station.arrangement,
            progressionLength: context.chordProgression.length,
            seed: context.seed,
        });
    }

    /** A length within the station's range, in whole chord progression cycles. */
    static plan(options: PlanOptions): ArrangementPlan {
        const { arrangement, progressionLength, seed } = options;
        const { intro, measures, outro } = arrangement;

        const target = SeededRandom.randomFromInterval(
            measures.min,
            measures.max,
            seed
        );
        const cycles = Math.max(1, Math.round(target / progressionLength));
        const mainLength = cycles * progressionLength;

        return {
            introLength: intro,
            mainLength,
            numMeasures: intro + mainLength + outro,
            outroLength: outro,
        };
    }

    /**
     * Fits an arc to a number of sections by repeating or dropping the middle;
     * the first and last always survive.
     */
    static stretchSections(arc: string[], count: number): string[] {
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

export { Arrangement };
export type { Section };
