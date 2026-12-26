import type { CompiledTrack } from "@beets/common";
import { Box, Stack } from "@chakra-ui/react";
import { groupBy } from "lodash-es";
import { DebugPanelRow } from "./debug-panel-row";
import { DebugPanelTriggerGroup } from "./debug-panel-trigger-group";

type DebugPanelProps = {
    endsAt: string;
    fadeStartsAt: string;
    nowFormatted: string;
    startedAt: string;
    track: CompiledTrack;
    trackLength: number;
};

function DebugPanel(props: DebugPanelProps) {
    const {
        endsAt,
        fadeStartsAt,
        nowFormatted,
        startedAt,
        track,
        trackLength,
    } = props;

    return (
        <Box
            backgroundColor="white"
            boxShadow="-4px 0 0px black"
            display="flex"
            flexDirection="column"
            fontSize="12px"
            height="100%"
            overflowY="auto"
            padding="16px"
            position="fixed"
            right={0}
            top={0}
            width="280px"
            zIndex={1000}>
            <Stack gap={1}>
                <Box as="span" fontWeight="bold" marginBottom={1}>
                    Debug Info
                </Box>
                <DebugPanelRow label="ID" value={track.id} />
                <DebugPanelRow label="Title" value={track.title} />
                <DebugPanelRow label="BPM" value={track.bpm} />
                <DebugPanelRow label="Key" value={track.key} />
                <DebugPanelRow label="Mode" value={track.mode} />
                <DebugPanelRow label="Measures" value={track.numMeasures} />
                <DebugPanelRow label="Samples" value={track.sampleIds.length} />
                <DebugPanelRow
                    label="Fade Out"
                    value={`${track.fadeOutDuration}s`}
                />
                <Box as="span" fontWeight="bold" marginBottom={1} marginTop={2}>
                    Timing
                </Box>
                <DebugPanelRow label="Length" value={`${trackLength}s`} />
                <DebugPanelRow label="Started At" value={startedAt} />
                <DebugPanelRow label="Fade At" value={fadeStartsAt} />
                <DebugPanelRow label="Ends At" value={endsAt} />
                <DebugPanelRow label="Now" value={nowFormatted} />
                <Box as="span" fontWeight="bold" marginBottom={1} marginTop={2}>
                    Ambience ({track.ambience.length})
                </Box>
                {track.ambience.map((entry) => (
                    <DebugPanelRow
                        key={entry.sampleId}
                        label={entry.sampleId}
                        value={entry.volume}
                    />
                ))}
                <Box as="span" fontWeight="bold" marginBottom={1} marginTop={2}>
                    Triggers ({track.triggers.length})
                </Box>
                {Object.entries(
                    groupBy(track.triggers, (trigger) => trigger.sampleId)
                ).map(([sampleId, triggers]) => (
                    <DebugPanelTriggerGroup
                        key={sampleId}
                        sampleId={sampleId}
                        triggers={triggers}
                    />
                ))}
            </Stack>
        </Box>
    );
}

export { DebugPanel };
