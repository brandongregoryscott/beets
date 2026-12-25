import type { PreparedSample } from "@beets/common";
import { Button, Box, Flex, Stack } from "@chakra-ui/react";
import type { AuditionPlaybackOptions } from "@/audio/sample-audition";

type SampleSlicesProps = {
    onPlay: (sample: PreparedSample, options: AuditionPlaybackOptions) => void;
    sample: PreparedSample;
};

function SampleSlices(props: SampleSlicesProps) {
    const { onPlay, sample } = props;
    const { slices } = sample;

    if (slices == null) {
        return null;
    }

    return (
        <Stack gap={1}>
            <Box color="#808080" fontSize="11px">
                {slices.length} slices — click to play a slice
            </Box>
            <Flex flexWrap="wrap" gap={1}>
                {slices.map((slice, index) => {
                    const end = slices[index + 1] ?? sample.duration;

                    function handlePlaySlice() {
                        onPlay(sample, {
                            duration: end - slice,
                            offset: slice,
                        });
                    }

                    return (
                        <Button
                            fontSize="11px"
                            key={index}
                            onClick={handlePlaySlice}
                            padding="2px 6px">
                            {index}
                        </Button>
                    );
                })}
            </Flex>
        </Stack>
    );
}

export { SampleSlices };
