import type { Sample, SampleType } from "@beets/common";
import { Box, Flex, IconButton } from "@chakra-ui/react";
import { sample as pickSample, isEmpty } from "lodash-es";
import { useMemo } from "react";
import type { SelectItem } from "@/components";
import { PlayIcon, SearchableSelect } from "@/components";
import { SampleUtils } from "@/utilities/sample-utils";

type SongSampleControlsProps = {
    fallbackTypes: readonly SampleType[];
    items: SelectItem[];
    layerName: string;
    maxOffsetSeconds?: number;
    onPreview: (sample: Sample) => void;
    onSwap: (sampleId: string) => void;
    previewing: boolean;
    sampleId: string;
    samplesById: ReadonlyMap<string, Sample>;
};

function SongSampleControls(props: SongSampleControlsProps) {
    const {
        fallbackTypes,
        items,
        layerName,
        maxOffsetSeconds = 0,
        onPreview,
        onSwap,
        previewing,
        sampleId,
        samplesById,
    } = props;
    const sample = samplesById.get(sampleId);
    const name = sample?.name ?? `Missing sample (${sampleId})`;
    const sampleType = sample?.metadata.type;
    const choices = useMemo(() => {
        const types = sampleType == null ? fallbackTypes : [sampleType];
        const matching = SampleUtils.filterSampleChoicesByType(
            items,
            samplesById,
            types
        );

        return matching.some((item) => item.value === sampleId)
            ? matching
            : [{ label: name, value: sampleId }, ...matching];
    }, [fallbackTypes, items, name, sampleId, samplesById, sampleType]);
    const previewLabel = previewing
        ? `Stop preview of ${name}`
        : `Preview ${name}`;
    const rerollLabel = `Reroll ${name} in ${layerName}`;
    const rerollItems = useMemo(
        () =>
            sample == null
                ? []
                : items.filter((item) => {
                      const candidate = samplesById.get(item.value);

                      return (
                          candidate != null &&
                          SampleUtils.isCompatibleRerollSample(
                              sample,
                              candidate,
                              maxOffsetSeconds
                          )
                      );
                  }),
        [items, maxOffsetSeconds, sample, samplesById]
    );

    function handlePreview() {
        if (sample != null) {
            onPreview(sample);
        }
    }

    function handleSelect(id: string) {
        if (id !== sampleId) {
            onSwap(id);
        }
    }

    function handleReroll() {
        const next = pickSample(rerollItems);

        if (next != null) {
            onSwap(next.value);
        }
    }

    return (
        <Flex alignItems="center" gap="2" minWidth="0">
            <IconButton
                aria-label={previewLabel}
                disabled={sample == null}
                onClick={handlePreview}
                size="xs"
                title={sample == null ? "Sample unavailable" : previewLabel}
                variant="outline">
                {previewing ? (
                    <Box
                        aria-hidden="true"
                        as="span"
                        background="ink"
                        boxSize="10px"
                    />
                ) : (
                    <PlayIcon size={12} />
                )}
            </IconButton>
            <SearchableSelect
                ariaLabel={`Replace ${name} in ${layerName}`}
                items={choices}
                onSelect={handleSelect}
                placeholder="Search samples…"
                selectedLabel={sample?.name.split("/").at(-1) ?? name}
                size="xs"
                value={sampleId}
            />
            <IconButton
                aria-label={rerollLabel}
                disabled={isEmpty(rerollItems)}
                onClick={handleReroll}
                size="xs"
                title={
                    isEmpty(rerollItems)
                        ? "No compatible replacements"
                        : rerollLabel
                }
                variant="outline">
                ↻
            </IconButton>
        </Flex>
    );
}

export { SongSampleControls };
