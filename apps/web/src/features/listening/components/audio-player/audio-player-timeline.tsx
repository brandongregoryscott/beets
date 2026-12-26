import { Flex } from "@chakra-ui/react";
import { NumericLabel } from "@/components/numeric-label";
import { Progress } from "@/components/progress";
import { Tooltip } from "@/components/tooltip";
import type { PlaybackPresentation } from "./playback-presentation";

type AudioPlayerTimelineProps = {
    isDebug: boolean;
    isPlaying: boolean;
    presentation: PlaybackPresentation;
};

/** Progress and timestamps share the same position snapshot as debug details. */
function AudioPlayerTimeline(props: AudioPlayerTimelineProps) {
    const { isDebug, isPlaying, presentation } = props;

    return (
        <>
            {" "}
            <Progress
                fadePoint={isDebug ? presentation.fadePointPercent : undefined}
                fadeTooltip={
                    isDebug
                        ? `Fade out at ${presentation.fadeStartsAt}`
                        : undefined
                }
                opacity={isPlaying ? 1 : 0.3}
                value={presentation.progressPercent}
            />
            <Flex justifyContent="space-between">
                <Tooltip disabled={!isDebug} text={presentation.startedAt}>
                    <NumericLabel>{presentation.elapsedLabel}</NumericLabel>
                </Tooltip>
                {isDebug && (
                    <Tooltip text={presentation.nowFormatted}>
                        <NumericLabel>now</NumericLabel>
                    </Tooltip>
                )}
                <Tooltip disabled={!isDebug} text={presentation.endsAt}>
                    <NumericLabel>{presentation.durationLabel}</NumericLabel>
                </Tooltip>
            </Flex>
        </>
    );
}

export { AudioPlayerTimeline };
