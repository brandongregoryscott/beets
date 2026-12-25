import { Box, Grid, Stack, Text, chakra } from "@chakra-ui/react";

type StepGridProps = {
    /** Steps outside a partial final bar cannot be edited. */
    availableSteps?: number;
    /** Parent supplies a shared sample column when aligning several tracks. */
    hideLabels?: boolean;
    onToggle?: (track: string, step: number) => void;
    sampleIds?: Record<string, string>;
    tracks: Record<string, string>;
};

const STEPS_PER_BEAT = 4;

/** Four groups of sixteenth notes. Group spacing marks beats, never events. */
function StepGrid(props: StepGridProps) {
    const {
        availableSteps = 16,
        hideLabels = false,
        onToggle,
        sampleIds,
        tracks,
    } = props;

    return (
        <Stack gap="2" minWidth="0" width="full">
            {Object.entries(tracks).map(([track, pattern]) => {
                const editable = onToggle != null && /^[x-]*$/.test(pattern);

                return (
                    <Grid
                        alignItems="center"
                        gap="3"
                        key={track}
                        templateColumns={
                            hideLabels ? "1fr" : "224px minmax(480px, 1fr)"
                        }>
                        {!hideLabels && (
                            <Box fontSize="xs" overflowWrap="anywhere">
                                {track}
                                {sampleIds?.[track] != null && (
                                    <Text color="muted" fontSize="xs">
                                        {sampleIds[track]}
                                    </Text>
                                )}
                            </Box>
                        )}
                        <Grid
                            gap={hideLabels ? "2" : "3"}
                            templateColumns="repeat(4, 1fr)">
                            {Array.from(
                                {
                                    length: Math.ceil(
                                        pattern.length / STEPS_PER_BEAT
                                    ),
                                },
                                (_unused, beat) => (
                                    <Grid
                                        gap={hideLabels ? "0.5" : "1"}
                                        key={beat}
                                        templateColumns="repeat(4, 1fr)">
                                        {[
                                            ...pattern.slice(
                                                beat * 4,
                                                beat * 4 + 4
                                            ),
                                        ].map((character, subdivision) => {
                                            const step = beat * 4 + subdivision;
                                            const enabled =
                                                editable &&
                                                step < availableSteps;

                                            function handleToggleStep() {
                                                onToggle?.(track, step);
                                            }

                                            return (
                                                <chakra.button
                                                    _disabled={{
                                                        cursor: "not-allowed",
                                                        opacity: 0.35,
                                                    }}
                                                    _hover={{
                                                        background:
                                                            character === "x"
                                                                ? "muted"
                                                                : "gray.100",
                                                    }}
                                                    aria-label={`${track} step ${step + 1}`}
                                                    aria-pressed={
                                                        character === "x"
                                                    }
                                                    background={
                                                        character === "x"
                                                            ? "ink"
                                                            : "paper"
                                                    }
                                                    border="1px solid"
                                                    borderColor="line"
                                                    cursor="pointer"
                                                    disabled={!enabled}
                                                    height="8"
                                                    key={step}
                                                    minWidth="0"
                                                    onClick={handleToggleStep}
                                                    padding="0"
                                                    title={`Beat ${beat + 1} · sixteenth ${subdivision + 1} · ${character === "x" ? "Trigger" : "Empty"}${!editable ? " (read only)" : ""}`}
                                                    type="button"
                                                />
                                            );
                                        })}
                                    </Grid>
                                )
                            )}
                        </Grid>
                    </Grid>
                );
            })}
        </Stack>
    );
}

export { StepGrid };
