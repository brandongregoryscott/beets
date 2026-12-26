import type { Sample, Song, SongLayer } from "@beets/common";
import type { SetStateAction } from "react";
import {
    Box,
    Button,
    Card,
    Field,
    Flex,
    Grid,
    Heading,
    IconButton,
    Input,
    Text,
} from "@chakra-ui/react";
import { clamp, isEmpty } from "lodash-es";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Player } from "@/audio/player";
import { toaster } from "@/components";
import { useAudition } from "@/hooks/use-audition";
import { usePlayerSelector } from "@/hooks/use-player-state";
import { SampleUtils } from "@/utilities/sample-utils";
import type { SeekCommit } from "../hooks/use-song-preview";
import type { LayerUpdate, ToggleOptions } from "./song-layer-editor";
import { TRACK_COLUMNS, TRACK_GAP } from "../constants/tracks";
import { SongSteps } from "../utilities/song-steps";
import { SongAmbience } from "./song-ambience";
import { SongBarStrip } from "./song-bar-strip";
import { SongLayerEditor } from "./song-layer-editor";

type SongSequencerProps = {
    onChange: (
        edit: SetStateAction<Song>,
        options?: { mixOnly: boolean }
    ) => void;
    onSeek: (seconds: number) => void;
    onStopSong: () => void;
    player?: null | Player;
    samples: Sample[];
    seekCommit?: SeekCommit;
    seekDisabled: boolean;
    song: Song;
};

function SongSequencer(props: SongSequencerProps) {
    const {
        onChange,
        onSeek,
        onStopSong,
        player = null,
        samples,
        seekCommit,
        seekDisabled,
        song,
    } = props;

    const { ambience, bpm, layers, lengthBeats, sections } = song.definition;
    const {
        error: auditionError,
        loadingId,
        playingId,
        toggle,
    } = useAudition();

    useEffect(() => {
        if (auditionError == null) {
            return;
        }

        let cancelled = false;

        // Chakra flushes toast updates synchronously, so publish outside the effect.
        queueMicrotask(() => {
            if (!cancelled) {
                toaster.update("song-sample-preview", {
                    title: auditionError,
                    type: "error",
                });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [auditionError]);

    const previewId = loadingId ?? playingId;
    const barCount = Math.ceil(lengthBeats / 4);
    const parkedSeconds = player == null ? seekCommit?.seconds : undefined;
    const playbackBar = usePlayerSelector(player, (state) => {
        const seconds = state.isPlaying ? state.positionSeconds : parkedSeconds;

        if (seconds == null) {
            return null;
        }

        // Compare timestamps at the boundary so rounding cannot misclassify a bar start.
        const nearestBar = Math.round((seconds * bpm) / (4 * 60));
        const bar =
            seconds < secondsAtBar(nearestBar, bpm)
                ? nearestBar - 1
                : nearestBar;

        return clamp(bar, 0, barCount - 1);
    });
    const [selection, setSelection] = useState({
        bar: playbackBar ?? 0,
        playbackBar,
        seekCommit,
    });

    // Keep manual navigation until the next playback bar or explicit seek.
    if (
        selection.playbackBar !== playbackBar ||
        selection.seekCommit !== seekCommit
    ) {
        setSelection({
            bar: playbackBar ?? selection.bar,
            playbackBar,
            seekCommit,
        });
    }

    const selectedBar = selection.bar;

    const setSelectedBar = useCallback(
        (bar: number) => setSelection((current) => ({ ...current, bar })),
        []
    );

    const handleSelectBar = useCallback(
        (bar: number) => onSeek(secondsAtBar(bar, bpm)),
        [bpm, onSeek]
    );

    const bar = Math.min(selectedBar, barCount - 1);
    const availableSteps = Math.ceil((lengthBeats - bar * 4) * 4);
    const section = sections.find(
        (entry) =>
            bar * 4 >= entry.startBeat &&
            bar * 4 < entry.startBeat + entry.lengthBeats
    );

    const samplesById = useMemo(
        () => new Map(samples.map((sample) => [sample.id, sample])),
        [samples]
    );
    const sampleOptions = useMemo(
        () =>
            samples.map((sample) => ({ label: sample.name, value: sample.id })),
        [samples]
    );

    const handlePreview = useCallback(
        (sample: Sample, gain?: number) => {
            onStopSong();
            toggle(
                SampleUtils.forPlayback(sample),
                gain == null ? undefined : { gain }
            );
        },
        [onStopSong, toggle]
    );

    const handleSwapAmbience = useCallback(
        (index: number, sampleId: string) => {
            onChange((current) => ({
                ...current,
                definition: {
                    ...current.definition,
                    ambience: current.definition.ambience.map(
                        (bed, position) =>
                            position === index ? { ...bed, sampleId } : bed
                    ),
                },
            }));
        },
        [onChange]
    );

    const updateLayers = useCallback(
        (update: (layers: SongLayer[]) => SongLayer[], mixOnly = false) => {
            onChange(
                (current) => ({
                    ...current,
                    definition: {
                        ...current.definition,
                        layers: update(current.definition.layers),
                    },
                }),
                { mixOnly }
            );
        },
        [onChange]
    );

    const handleUpdateLayer = useCallback(
        (layerId: string, update: LayerUpdate, mixOnly?: boolean) => {
            updateLayers(
                (current) =>
                    current.map((layer) =>
                        layer.id === layerId ? update(layer) : layer
                    ),
                mixOnly
            );
        },
        [updateLayers]
    );

    const handleRemoveLayer = useCallback(
        (layerId: string) => {
            updateLayers((current) =>
                current.filter((layer) => layer.id !== layerId)
            );
        },
        [updateLayers]
    );

    const handleToggle = useCallback(
        (options: ToggleOptions) => {
            const eventId = crypto.randomUUID();

            onChange((current) =>
                SongSteps.toggle(current, { ...options, bar }, eventId)
            );
        },
        [bar, onChange]
    );

    function handleAddLayer() {
        const id = crypto.randomUUID();

        updateLayers((current) => [
            ...current,
            {
                events: [],
                gain: 1,
                id,
                name: `Layer ${current.length + 1}`,
            },
        ]);
    }

    function handlePreviousBar() {
        setSelectedBar(bar - 1);
    }

    function handleBarChange(event: React.ChangeEvent<HTMLInputElement>) {
        const next = Number(event.target.value);

        if (Number.isFinite(next)) {
            setSelectedBar(
                Math.max(0, Math.min(barCount - 1, Math.trunc(next) - 1))
            );
        }
    }

    function handleNextBar() {
        setSelectedBar(bar + 1);
    }

    return (
        <Card.Root aria-label="Song sequencer" as="section">
            <Flex
                alignItems="center"
                borderBottom="1px solid"
                borderColor="line"
                flexWrap="wrap"
                gap="4"
                padding="4">
                <Heading as="h2" marginRight="auto" size="md">
                    Step sequencer
                </Heading>
                <Flex alignItems="center" gap="3">
                    <IconButton
                        aria-label="Previous bar"
                        disabled={bar === 0}
                        onClick={handlePreviousBar}
                        size="sm">
                        ←
                    </IconButton>
                    <Field.Root
                        alignItems="center"
                        flexDirection="row"
                        width="auto">
                        <Field.Label margin="0">Bar</Field.Label>
                        <Input
                            aria-label="Bar"
                            max={barCount}
                            min={1}
                            onChange={handleBarChange}
                            size="sm"
                            type="number"
                            value={bar + 1}
                            width="16"
                        />
                    </Field.Root>
                    <Text fontSize="sm">/ {barCount}</Text>
                    <IconButton
                        aria-label="Next bar"
                        disabled={bar === barCount - 1}
                        onClick={handleNextBar}
                        size="sm">
                        →
                    </IconButton>
                </Flex>
                <Button onClick={handleAddLayer} size="sm">
                    + Add layer
                </Button>
            </Flex>
            <SongBarStrip
                bar={bar}
                barCount={barCount}
                disabled={seekDisabled}
                onSelect={handleSelectBar}
                sections={sections}
            />
            <Text
                borderBottom="1px solid"
                borderColor="line"
                color="muted"
                fontSize="xs"
                paddingX="4"
                paddingY="3">
                {section != null && `${section.name} · `}4/4 · 1/16 grid · Each
                group is one beat. Filled = trigger; empty = rest. Sound length
                follows the sample.
            </Text>
            <Box overflowX="auto">
                <Box minWidth="872px">
                    <Grid
                        alignItems="center"
                        aria-hidden="true"
                        background="gray.100"
                        borderBottom="1px solid"
                        borderColor="line"
                        color="muted"
                        fontSize="2xs"
                        gap={TRACK_GAP}
                        paddingX="4"
                        paddingY="2"
                        templateColumns={TRACK_COLUMNS}>
                        <Text>SAMPLE TRACK</Text>
                        <Text>VOLUME</Text>
                        <Grid gap="2" templateColumns="repeat(4, 1fr)">
                            {[1, 2, 3, 4].map((beat) => (
                                <Grid
                                    gap="0.5"
                                    key={beat}
                                    templateColumns="repeat(4, 1fr)"
                                    textAlign="center">
                                    <Text color="ink" fontWeight="bold">
                                        {beat}
                                    </Text>
                                    <Text>e</Text>
                                    <Text>&amp;</Text>
                                    <Text>a</Text>
                                </Grid>
                            ))}
                        </Grid>
                        <Box />
                    </Grid>
                    {isEmpty(layers) && (
                        <Text color="muted" padding="4">
                            Add a layer to start sequencing.
                        </Text>
                    )}
                    {layers.map((layer) => (
                        <SongLayerEditor
                            availableSteps={availableSteps}
                            bar={bar}
                            items={sampleOptions}
                            key={layer.id}
                            layer={layer}
                            onPreview={handlePreview}
                            onRemove={handleRemoveLayer}
                            onToggle={handleToggle}
                            onUpdate={handleUpdateLayer}
                            previewId={previewId}
                            samplesById={samplesById}
                        />
                    ))}
                    {!isEmpty(ambience) && (
                        <SongAmbience
                            beds={ambience}
                            items={sampleOptions}
                            onPreview={handlePreview}
                            onSwap={handleSwapAmbience}
                            previewId={previewId}
                            samplesById={samplesById}
                            trackColumns={TRACK_COLUMNS}
                            trackGap={TRACK_GAP}
                        />
                    )}
                </Box>
            </Box>
        </Card.Root>
    );
}

function secondsAtBar(bar: number, bpm: number): number {
    return (bar * 4 * 60) / bpm;
}

export { SongSequencer };
