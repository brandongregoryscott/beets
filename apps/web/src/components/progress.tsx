import { Box, Progress as ChakraProgress } from "@chakra-ui/react";
import { Tooltip } from "@/components/tooltip";

type ProgressProps = {
    fadePoint?: number;
    fadeTooltip?: string;
    opacity?: number;
    value: number;
};

function Progress(props: ProgressProps) {
    const { fadePoint, fadeTooltip, opacity, value } = props;
    const showFadeMarker = fadePoint != null && fadePoint < 100;

    return (
        <Box position="relative" width="100%">
            <ChakraProgress.Root aria-label="Song progress" value={value}>
                <ChakraProgress.Track>
                    <ChakraProgress.Range style={{ opacity }} />
                </ChakraProgress.Track>
            </ChakraProgress.Root>
            {showFadeMarker && (
                <Box
                    position="absolute"
                    style={{ left: `${fadePoint}%` }}
                    top="2px">
                    <Tooltip
                        text={
                            fadeTooltip ??
                            `Fade out at ${Math.round(fadePoint)}%`
                        }>
                        <Box
                            _hover={{ backgroundColor: "#555" }}
                            backgroundColor="#888"
                            cursor="default"
                            height="20px"
                            width="4px"
                        />
                    </Tooltip>
                </Box>
            )}
        </Box>
    );
}

export { Progress };
