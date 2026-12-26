import type { Sample, PreparedSample, SampleType } from "@beets/common";
import { isEmpty } from "lodash-es";
import type { SelectItem } from "@/components";
import { config } from "@/config";

class SampleUtils {
    static filterSampleChoicesByType(
        items: SelectItem[],
        samplesById: ReadonlyMap<string, Sample>,
        types: readonly SampleType[]
    ): SelectItem[] {
        if (isEmpty(types)) {
            return items;
        }

        return items.filter((item) => {
            const type = samplesById.get(item.value)?.metadata.type;

            return type != null && types.includes(type);
        });
    }

    /** Retain the database identity for audio and the source name for prep corrections. */
    static forPlayback(sample: Sample): PreparedSample {
        const file = sample.audioUrl.startsWith("/")
            ? `${(config.API_URL ?? "").replace(/\/$/, "")}${sample.audioUrl}`
            : sample.audioUrl;

        return { ...sample.metadata, file, id: sample.id, name: sample.name };
    }

    static isCompatibleRerollSample(
        sample: Sample,
        replacement: Sample,
        maxOffsetSeconds: number
    ): boolean {
        const source = sample.metadata;
        const candidate = replacement.metadata;

        if (
            sample.id === replacement.id ||
            source.type !== candidate.type ||
            source.role !== candidate.role
        ) {
            return false;
        }

        return (
            candidate.duration > maxOffsetSeconds &&
            (source.role != null ||
                (source.bars === candidate.bars &&
                    source.key === candidate.key &&
                    source.mode === candidate.mode &&
                    (source.pitch ?? null) === (candidate.pitch ?? null)))
        );
    }

    /** Low fit confidence needs listening, not automatic acceptance. */
    static needsReview(this: void, sample: PreparedSample): boolean {
        return sample.fitConfidence < 0.5;
    }
}

export { SampleUtils };
