import type { CompiledTrigger } from "@beets/common";
import { Box, Stack } from "@chakra-ui/react";
import { DebugPanelNoteCell } from "./debug-panel-note-cell";
import { DebugPanelNoteHeader } from "./debug-panel-note-header";

type DebugPanelTriggerGroupProps = {
    sampleId: string;
    triggers: CompiledTrigger[];
};

function DebugPanelTriggerGroup(props: DebugPanelTriggerGroupProps) {
    const { sampleId, triggers } = props;

    return (
        <Stack gap={1} marginTop={2}>
            <Box as="span" fontWeight="bold">
                {sampleId} ({triggers.length})
            </Box>
            <Box overflowX="auto">
                <Box
                    as="table"
                    borderCollapse="collapse"
                    fontSize="11px"
                    width="100%">
                    <thead>
                        <tr>
                            <DebugPanelNoteHeader>
                                Time (s)
                            </DebugPanelNoteHeader>
                            <DebugPanelNoteHeader>
                                Offset (s)
                            </DebugPanelNoteHeader>
                            <DebugPanelNoteHeader>Rate</DebugPanelNoteHeader>
                            <DebugPanelNoteHeader>Vel</DebugPanelNoteHeader>
                        </tr>
                    </thead>
                    <tbody>
                        {triggers.map((trigger, triggerIndex) => (
                            <tr key={triggerIndex}>
                                <DebugPanelNoteCell>
                                    {trigger.time.toFixed(3)}
                                </DebugPanelNoteCell>
                                <DebugPanelNoteCell>
                                    {trigger.offset === 0
                                        ? "—"
                                        : trigger.offset.toFixed(3)}
                                </DebugPanelNoteCell>
                                <DebugPanelNoteCell>
                                    {trigger.rate.toFixed(3)}×
                                </DebugPanelNoteCell>
                                <DebugPanelNoteCell>
                                    {trigger.velocity.toFixed(2)}
                                </DebugPanelNoteCell>
                            </tr>
                        ))}
                    </tbody>
                </Box>
            </Box>
        </Stack>
    );
}

export { DebugPanelTriggerGroup };
