import type { Sample, SongDefinition } from "@beets/common";
import { SampleTypes } from "@beets/common";
import { Box, Flex, Grid, Heading, Text } from "@chakra-ui/react";
import { memo } from "react";
import type { SelectItem } from "@/components";
import { SongSampleControls } from "./song-sample-controls";

type SongAmbienceProps = {
    beds: SongDefinition["ambience"];
    items: SelectItem[];
    onPreview: (sample: Sample) => void;
    onSwap: (index: number, sampleId: string) => void;
    previewId?: string;
    samplesById: ReadonlyMap<string, Sample>;
    trackColumns: string;
    trackGap: string;
};

const SongAmbience = memo(function SongAmbience(props: SongAmbienceProps) {
    const {
        beds,
        items,
        onPreview,
        onSwap,
        previewId,
        samplesById,
        trackColumns,
        trackGap,
    } = props;

    return (
        <Box
            aria-label="Ambience layer"
            as="section"
            borderColor="line"
            borderTop="1px solid"
            paddingBottom="2">
            <Heading
                as="h3"
                background="gray.100"
                paddingX="4"
                paddingY="3"
                size="sm">
                Ambience
            </Heading>
            {beds.map(({ sampleId }, index) => {
                function handleSwapSample(id: string) {
                    onSwap(index, id);
                }

                return (
                    <Grid
                        alignItems="center"
                        gap={trackGap}
                        key={index}
                        paddingX="4"
                        paddingY="2"
                        templateColumns={trackColumns}>
                        <SongSampleControls
                            fallbackTypes={[SampleTypes.Ambience]}
                            items={items}
                            layerName="Ambience"
                            onPreview={onPreview}
                            onSwap={handleSwapSample}
                            previewing={previewId === sampleId}
                            sampleId={sampleId}
                            samplesById={samplesById}
                        />
                        <Flex
                            alignItems="center"
                            background="gray.100"
                            border="1px solid"
                            borderColor="line"
                            gridColumn="3"
                            height="8"
                            justifyContent="center">
                            <Text color="muted" fontSize="xs">
                                Loops throughout song
                            </Text>
                        </Flex>
                    </Grid>
                );
            })}
        </Box>
    );
});

export { SongAmbience };
