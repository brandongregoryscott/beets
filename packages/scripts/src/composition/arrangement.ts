import type { StationConfig } from "../types/index.ts";
import type { TheoryContext } from "./music-theory.ts";
import { CoreUtils } from "../utilities/core-utils.ts";

type Arrangement = {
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

/**
 * Plans a track's length within the station's range, in whole chord progression
 * cycles.
 */
class ArrangementUtils {
    static forContext(
        context: TheoryContext,
        station: StationConfig
    ): Arrangement {
        return ArrangementUtils.plan({
            arrangement: station.arrangement,
            progressionLength: context.chordProgression.length,
            seed: context.seed,
        });
    }

    static plan(options: PlanOptions): Arrangement {
        const { arrangement, progressionLength, seed } = options;
        const { intro, measures, outro } = arrangement;

        const target = CoreUtils.randomFromInterval(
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
}

export { ArrangementUtils };
export type { Arrangement };
