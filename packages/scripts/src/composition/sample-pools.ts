import type { DrumRole, PreparedSample } from "@beets/common";
import { groupBy, isEmpty } from "lodash-es";
import type { StationConfig } from "../types/index.ts";
import type { TheoryContext } from "./music-theory.ts";
import { KeyCompatibility } from "./key-compatibility.ts";

const DEFAULT_BASS_GROUP = "bass";

class SamplePools {
    static bass(
        library: Record<string, PreparedSample>,
        station: StationConfig
    ): PreparedSample[] {
        const layer = station.layers.bass;

        if (layer == null) {
            return [];
        }

        const group = layer.group ?? DEFAULT_BASS_GROUP;

        // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
        return Object.values(library)
            .filter(
                (sample) =>
                    sample.type === "one-shot" &&
                    sample.id.startsWith(`${station.id}/`) &&
                    sample.role == null &&
                    (group == null || sample.group === group)
            )
            .sort((left, right) => left.id.localeCompare(right.id));
    }

    static chops(
        library: Record<string, PreparedSample>,
        stationId: string,
        group?: string
    ): PreparedSample[] {
        // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
        return Object.values(library)
            .filter(
                (sample) =>
                    sample.type === "chop-source" &&
                    sample.id.startsWith(`${stationId}/`) &&
                    !isEmpty(sample.slices ?? []) &&
                    (group == null || sample.group === group)
            )
            .sort((left, right) => left.id.localeCompare(right.id));
    }

    static drumRoles(
        library: Record<string, PreparedSample>,
        stationId: string
    ): Map<DrumRole, PreparedSample[]> {
        const byRole = groupBy(
            Object.values(library).filter(
                (sample) =>
                    sample.role != null && sample.id.startsWith(`${stationId}/`)
            ),
            (sample) => sample.role
        );
        const grouped = new Map<DrumRole, PreparedSample[]>(
            Object.entries(byRole).map(([role, samples]) => [
                role as DrumRole,
                // eslint-disable-next-line collation/prefer-lodash -- Locale ordering preserves seeded sample selection.
                samples.sort((left, right) => left.id.localeCompare(right.id)),
            ])
        );

        return grouped;
    }

    static fx(
        library: Record<string, PreparedSample>,
        station: StationConfig
    ): PreparedSample[] {
        const group = station.layers.fx?.group;
        const bassIds = new Set(
            SamplePools.bass(library, station).map((sample) => sample.id)
        );

        // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
        return Object.values(library)
            .filter(
                (sample) =>
                    sample.type === "one-shot" &&
                    sample.id.startsWith(`${station.id}/`) &&
                    sample.role == null &&
                    !bassIds.has(sample.id) &&
                    (group == null || sample.group === group)
            )
            .sort((left, right) => left.id.localeCompare(right.id));
    }

    static loops(
        library: Record<string, PreparedSample>,
        station: StationConfig,
        context: TheoryContext
    ): PreparedSample[] {
        if (station.layers.loops == null) {
            return [];
        }

        return (
            // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
            Object.values(library)
                .filter(
                    (sample) =>
                        sample.type === "loop" &&
                        sample.id.startsWith(`${station.id}/`) &&
                        sample.bars != null &&
                        KeyCompatibility.matches(sample, {
                            key: context.tonic,
                            mode: context.mode,
                        }) &&
                        (station.layers.loops?.group == null ||
                            sample.group === station.layers.loops.group)
                )
                // Sorted so a seeded pick does not depend on manifest order.
                .sort((left, right) => left.id.localeCompare(right.id))
        );
    }
}

export { SamplePools };
