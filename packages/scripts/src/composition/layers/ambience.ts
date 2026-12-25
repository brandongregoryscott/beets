import type { TrackAmbience } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { AmbienceLayer } from "../../types/index.ts";
import type { LayerOptions } from "./layer-context.ts";
import { SeededRandom } from "../../utilities/seeded-random.ts";

const AMBIENCE_SALT = 61;

class Ambience {
    /** Beds loop independently of section rhythms. */
    static compose(
        options: Pick<
            LayerOptions<AmbienceLayer>,
            "context" | "layer" | "library" | "station"
        >
    ): TrackAmbience[] {
        const { context, layer, library, station } = options;
        const volume = layer.volume ?? 1;

        if (!isEmpty(layer.sampleIds ?? [])) {
            return (layer.sampleIds ?? []).map((sampleId) => ({
                sampleId,
                volume,
            }));
        }

        // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
        const candidates = Object.values(library)
            .filter(
                (sample) =>
                    sample.type === "ambience" &&
                    sample.id.startsWith(`${station.id}/`) &&
                    (layer.group == null || sample.group === layer.group)
            )
            .sort((left, right) => left.id.localeCompare(right.id));

        const chosen = new SeededRandom(context.seed + AMBIENCE_SALT).pick(
            candidates
        );

        return chosen == null ? [] : [{ sampleId: chosen.id, volume }];
    }
}

export { Ambience };
