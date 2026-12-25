import type { PreparedSample } from "@beets/common";
import { Button, Card, Box, Flex, Stack } from "@chakra-ui/react";
import { useState } from "react";
import type { AuditionPlaybackOptions } from "@/audio/sample-audition";
import { SampleAudition } from "@/audio/sample-audition";
import { RichSelect } from "@/components/rich-select";
import { MetadataDetail } from "./metadata-detail";
import { SampleOverride } from "./sample-override";
import { SampleSlices } from "./sample-slices";

type SampleCorrectionEditorProps = {
    loadingId?: string;
    onDrone: (sample: PreparedSample, key: string, mode: string) => void;
    onPlay: (sample: PreparedSample, options: AuditionPlaybackOptions) => void;
    onStop: () => void;
    onToggle: (sample: PreparedSample) => void;
    playingId?: string;
    sample: PreparedSample;
};

type Correction = { id: string; key: string; mode: string };

const MODES = ["major", "minor"];

function SampleCorrectionEditor(props: SampleCorrectionEditorProps) {
    const { loadingId, onDrone, onPlay, onStop, onToggle, playingId, sample } =
        props;

    // Preserve the last correction, but apply it only to the sample it belongs to.
    const [correction, setCorrection] = useState<Correction>();
    const applied = correction?.id === sample.id ? correction : undefined;
    const droneKey = applied?.key ?? sample.key ?? "C";
    const droneMode = applied?.mode ?? sample.mode ?? "major";
    const isCorrected = applied != null;
    const playLabel = sample.id === playingId ? "■ stop" : "▶ play";

    function handleToggle() {
        onToggle(sample);
    }

    function handleDrone() {
        onDrone(sample, droneKey, droneMode);
    }

    function handleKeySelect(key: string) {
        setCorrection({
            id: sample.id,
            key,
            mode: droneMode,
        });
    }

    function handleModeSelect(mode: string) {
        setCorrection({
            id: sample.id,
            key: droneKey,
            mode,
        });
    }

    return (
        <Card.Root marginBottom="4" padding="4">
            <Stack gap={3}>
                <Box fontWeight="bold">{sample.name ?? sample.id}</Box>
                <Flex flexWrap="wrap" gap={4}>
                    <MetadataDetail
                        label="fit"
                        value={`${sample.fit} (${sample.fitStrategy})`}
                    />
                    <MetadataDetail
                        label="confidence"
                        value={sample.fitConfidence.toFixed(2)}
                    />
                    <MetadataDetail
                        label="detected key"
                        value={
                            sample.key == null
                                ? "unknown"
                                : `${sample.key} ${sample.mode ?? ""}`
                        }
                    />
                    <MetadataDetail label="pitch" value={sample.pitch ?? "—"} />
                </Flex>

                <Flex alignItems="center" flexWrap="wrap" gap={2}>
                    <Button
                        fontSize="12px"
                        onClick={handleToggle}
                        padding="6px 12px">
                        {sample.id === loadingId
                            ? "■ cancel loading"
                            : playLabel}
                    </Button>
                    <Button
                        fontSize="12px"
                        onClick={handleDrone}
                        padding="6px 12px">
                        ▶ against drone
                    </Button>
                    <Button fontSize="12px" onClick={onStop} padding="6px 12px">
                        stop drone
                    </Button>

                    <Box
                        color="#808080"
                        fontSize="10px"
                        letterSpacing="0.08em"
                        marginLeft="8px"
                        textTransform="uppercase">
                        drone
                    </Box>
                    <Box flexShrink="0" width="24">
                        <RichSelect
                            ariaLabel="Drone key"
                            items={SampleAudition.keys.map((key) => ({
                                label: key,
                                value: key,
                            }))}
                            onSelect={handleKeySelect}
                            size="sm"
                            value={droneKey}
                        />
                    </Box>
                    <Box flexShrink="0" width="32">
                        <RichSelect
                            ariaLabel="Drone mode"
                            items={MODES.map((mode) => ({
                                label: mode,
                                value: mode,
                            }))}
                            onSelect={handleModeSelect}
                            size="sm"
                            value={droneMode}
                        />
                    </Box>
                </Flex>

                <SampleSlices onPlay={onPlay} sample={sample} />

                {isCorrected ? (
                    <SampleOverride
                        droneKey={droneKey}
                        droneMode={droneMode}
                        id={sample.name ?? sample.id}
                    />
                ) : (
                    <Box color="#808080" fontSize="11px">
                        Pick a key and mode to hear the sample against a
                        different drone. Change one and the override to paste
                        appears here.
                    </Box>
                )}
            </Stack>
        </Card.Root>
    );
}

export { SampleCorrectionEditor };
