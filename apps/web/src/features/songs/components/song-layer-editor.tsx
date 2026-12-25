import type { Sample, SampleType, SongLayer } from "@beets/common";
import { SampleTypes } from "@beets/common";
import {
    Box,
    Button,
    Flex,
    Grid,
    IconButton,
    Input,
    Text,
} from "@chakra-ui/react";
import { isEmpty, omit, uniq } from "lodash-es";
import { memo, useCallback, useMemo, useState } from "react";
import type { SelectItem } from "@/components";
import { SearchableSelect } from "@/components";
import { SampleUtils } from "@/utilities/sample-utils";
import { TRACK_COLUMNS, TRACK_GAP } from "../constants/tracks";
import { SongSteps } from "../utilities/song-steps";
import { SongSampleControls } from "./song-sample-controls";
import { SongSampleSteps } from "./song-sample-steps";
import { SongVolume } from "./song-volume";

type SongLayerEditorProps = {
    availableSteps: number;
    bar: number;
    items: SelectItem[];
    layer: SongLayer;
    onPreview: (sample: Sample, gain: number) => void;
    onRemove: (layerId: string) => void;
    onToggle: (options: ToggleOptions) => void;
    onUpdate: (layerId: string, update: LayerUpdate, mixOnly?: boolean) => void;
    previewId?: string;
    samplesById: ReadonlyMap<string, Sample>;
};

type LayerUpdate = (layer: SongLayer) => SongLayer;

type ToggleOptions = {
    layerId: string;
    sampleId: string;
    step: number;
};

// Generated songs use the composition layer name as the stable layer ID.
const SAMPLE_TYPE_BY_LAYER = new Map<string, SampleType>([
    ["ambience", SampleTypes.Ambience],
    ["bass", SampleTypes.OneShot],
    ["chops", SampleTypes.ChopSource],
    ["drums", SampleTypes.OneShot],
    ["fx", SampleTypes.OneShot],
    ["loops", SampleTypes.Loop],
]);

const SongLayerEditor = memo(function SongLayerEditor(
    props: SongLayerEditorProps
) {
    const {
        availableSteps,
        bar,
        items,
        layer,
        onPreview,
        onRemove,
        onToggle,
        onUpdate,
        previewId,
        samplesById,
    } = props;
    const { events, id: layerId, name: layerName, sampleGains } = layer;
    const sampleTrackIds = uniq([
        ...events.map((event) => event.sampleId),
        ...Object.keys(sampleGains ?? {}),
    ]);

    // Stable track keys keep the sample field mounted when its sample changes.
    // The saved Song can also restore empty tracks with explicit volume settings.
    const [trackedSampleTracks, setTrackedSampleTracks] = useState(() =>
        sampleTrackIds.map((sampleId) => ({
            key: `initial-${sampleId}`,
            sampleId,
        }))
    );
    const patterns = useMemo(
        () => SongSteps.patterns(events, bar),
        [bar, events]
    );
    const maxOffsetSecondsBySampleId = useMemo(() => {
        const offsets = new Map<string, number>();

        for (const { offsetSeconds, sampleId } of events) {
            offsets.set(
                sampleId,
                Math.max(offsetSeconds, offsets.get(sampleId) ?? 0)
            );
        }

        return offsets;
    }, [events]);
    const trackedIds = useMemo(
        () => new Set(trackedSampleTracks.map((track) => track.sampleId)),
        [trackedSampleTracks]
    );
    const untrackedIds = new Set(
        sampleTrackIds.filter((id) => !trackedIds.has(id))
    );
    const tracks = [
        ...trackedSampleTracks,
        ...Array.from(untrackedIds, (sampleId) => ({
            key: sampleId,
            sampleId,
        })),
    ];
    const unassignedItems = useMemo(
        () => items.filter((item) => !trackedIds.has(item.value)),
        [items, trackedIds]
    );
    const availableItems =
        untrackedIds.size === 0
            ? unassignedItems
            : unassignedItems.filter((item) => !untrackedIds.has(item.value));
    const layerType = SAMPLE_TYPE_BY_LAYER.get(layerId);
    const trackTypes = uniq(
        tracks.flatMap(({ sampleId }) => {
            const type = samplesById.get(sampleId)?.metadata.type;

            return type == null ? [] : [type];
        })
    );
    const namedType = SAMPLE_TYPE_BY_LAYER.get(layerName.trim().toLowerCase());
    const fallbackType =
        layerType ?? (isEmpty(trackTypes) ? namedType : undefined);
    const layerTypes = fallbackType == null ? trackTypes : [fallbackType];
    const addItems = SampleUtils.filterSampleChoicesByType(
        availableItems,
        samplesById,
        layerTypes
    );

    function handleAddSample(sampleId: string) {
        const key = crypto.randomUUID();

        setTrackedSampleTracks((current) => [...current, { key, sampleId }]);
    }

    const handleToggle = useCallback(
        (sampleId: string, step: number) => {
            setTrackedSampleTracks((current) =>
                current.some((track) => track.sampleId === sampleId)
                    ? current
                    : [...current, { key: sampleId, sampleId }]
            );

            onToggle({ layerId, sampleId, step });
        },
        [layerId, onToggle]
    );

    function handleRemoveSample(sampleId: string) {
        setTrackedSampleTracks((current) =>
            current.filter((track) => track.sampleId !== sampleId)
        );

        onUpdate(layerId, (current) => ({
            ...current,
            events: current.events.filter(
                (event) => event.sampleId !== sampleId
            ),
            ...(current.sampleGains != null && {
                sampleGains: omit(current.sampleGains, [sampleId]),
            }),
        }));
    }

    function handleSwapSample(sampleId: string, replacementId: string) {
        const replacement = samplesById.get(replacementId);

        if (replacement == null) {
            return;
        }

        setTrackedSampleTracks((current) =>
            current.some((track) => track.sampleId === sampleId)
                ? current.map((track) =>
                      track.sampleId === sampleId
                          ? { ...track, sampleId: replacementId }
                          : track
                  )
                : [...current, { key: sampleId, sampleId: replacementId }]
        );

        onUpdate(layerId, (current) => {
            const gain = current.sampleGains?.[sampleId];

            return {
                ...current,
                events: current.events.map((event) =>
                    event.sampleId === sampleId
                        ? {
                              ...event,
                              offsetSeconds:
                                  event.offsetSeconds <
                                  replacement.metadata.duration
                                      ? event.offsetSeconds
                                      : 0,
                              sampleId: replacementId,
                          }
                        : event
                ),
                ...(gain != null && {
                    sampleGains: {
                        ...omit(current.sampleGains, [sampleId]),
                        [replacementId]: gain,
                    },
                }),
            };
        });
    }

    function handleLayerNameChange(event: React.ChangeEvent<HTMLInputElement>) {
        const name = event.target.value;

        onUpdate(layerId, (current) => ({ ...current, name }));
    }

    function handleLayerGainChange(gain: number) {
        onUpdate(layerId, (current) => ({ ...current, gain }), true);
    }

    function handleRemoveLayer() {
        onRemove(layerId);
    }

    return (
        <Box
            _last={{ borderBottomWidth: "0" }}
            aria-label={`${layer.name} layer`}
            as="section"
            borderBottom="1px solid"
            borderColor="line"
            paddingBottom="2">
            <Flex
                alignItems="center"
                background="gray.100"
                gap="4"
                paddingX="4"
                paddingY="3">
                <Input
                    aria-label={`Layer name ${layer.id}`}
                    onChange={handleLayerNameChange}
                    size="sm"
                    value={layer.name}
                    width="180px"
                />
                <SongVolume
                    gain={layer.gain}
                    label={`${layerName} volume`}
                    onChange={handleLayerGainChange}
                />
                <Button
                    aria-label={`Remove ${layer.name} layer`}
                    marginLeft="auto"
                    onClick={handleRemoveLayer}
                    size="sm"
                    variant="plain">
                    Remove layer
                </Button>
            </Flex>
            {tracks.map(({ key, sampleId }) => {
                const sample = samplesById.get(sampleId);
                const name = sample?.name ?? `Missing sample (${sampleId})`;
                const gain = sampleGains?.[sampleId] ?? 1;

                function handlePreviewSample(selected: Sample) {
                    onPreview(selected, layer.gain * gain);
                }

                function handleReplaceSample(id: string) {
                    handleSwapSample(sampleId, id);
                }

                function handleSampleGainChange(nextGain: number) {
                    onUpdate(
                        layerId,
                        (current) => ({
                            ...current,
                            sampleGains: {
                                ...current.sampleGains,
                                [sampleId]: nextGain,
                            },
                        }),
                        true
                    );
                }

                function handleDeleteSample() {
                    handleRemoveSample(sampleId);
                }

                return (
                    <Grid
                        alignItems="center"
                        aria-label={`${name} sample track`}
                        gap={TRACK_GAP}
                        key={key}
                        paddingX="4"
                        paddingY="2"
                        role="group"
                        templateColumns={TRACK_COLUMNS}>
                        <SongSampleControls
                            fallbackTypes={layerTypes}
                            items={availableItems}
                            layerName={layerName}
                            maxOffsetSeconds={maxOffsetSecondsBySampleId.get(
                                sampleId
                            )}
                            onPreview={handlePreviewSample}
                            onSwap={handleReplaceSample}
                            previewing={previewId === sampleId}
                            sampleId={sampleId}
                            samplesById={samplesById}
                        />
                        <SongVolume
                            compact={true}
                            gain={gain}
                            label={`${name} volume in ${layerName}`}
                            onChange={handleSampleGainChange}
                        />
                        <SongSampleSteps
                            availableSteps={availableSteps}
                            onToggle={handleToggle}
                            pattern={
                                patterns.get(sampleId) ?? "----------------"
                            }
                            sampleId={sampleId}
                        />
                        <IconButton
                            aria-label={`Remove ${name} from ${layerName}`}
                            onClick={handleDeleteSample}
                            size="xs"
                            title="Remove this sample from all bars in this layer"
                            variant="plain">
                            ×
                        </IconButton>
                    </Grid>
                );
            })}
            <Flex alignItems="center" gap="3" paddingX="4" paddingY="2">
                <Box maxWidth="400px" width="full">
                    <SearchableSelect
                        ariaLabel={`Add sample to ${layer.name}`}
                        items={addItems}
                        onSelect={handleAddSample}
                        placeholder={`Search samples to add to ${layer.name}…`}
                        size="sm"
                        value=""
                    />
                </Box>
                {isEmpty(tracks) && (
                    <Text color="muted" fontSize="xs">
                        Add a sample track, then click steps to add triggers.
                    </Text>
                )}
            </Flex>
        </Box>
    );
});

export type { LayerUpdate, ToggleOptions };
export { SongLayerEditor };
