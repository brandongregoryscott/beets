import type { PreparedSample } from "@beets/common";
import { Button, Card, Box, Flex } from "@chakra-ui/react";
import { useState } from "react";
import { SampleUtils } from "@/utilities/sample-utils";
import { SampleTable } from "./sample-table";

type SampleBrowserProps = {
    loadingId?: string;
    onSelect: (sample: PreparedSample) => void;
    onToggle: (sample: PreparedSample) => void;
    playingId?: string;
    samples: PreparedSample[];
    selectedId?: string;
};

type Filter = "all" | "chops" | "loops" | "review";

function SampleBrowser(props: SampleBrowserProps) {
    const { loadingId, onSelect, onToggle, playingId, samples, selectedId } =
        props;

    const [filter, setFilter] = useState<Filter>("all");
    const visible = samples.filter((sample) => matches(sample, filter));

    return (
        <>
            <Card.Root padding="4">
                <Flex
                    alignItems="center"
                    flexWrap="wrap"
                    gap={3}
                    justifyContent="space-between">
                    <Box fontSize="13px">
                        {samples.length} samples ·{" "}
                        {samples.filter(SampleUtils.needsReview).length} need
                        your ear
                    </Box>
                    <Flex flexWrap="wrap" gap={2}>
                        {(["all", "review", "loops", "chops"] as Filter[]).map(
                            (option) => {
                                function handleFilter() {
                                    setFilter(option);
                                }

                                return (
                                    <Button
                                        aria-pressed={filter === option}
                                        backgroundColor={
                                            filter === option
                                                ? "#e0e0e0"
                                                : "white"
                                        }
                                        fontSize="12px"
                                        key={option}
                                        onClick={handleFilter}
                                        padding="4px 10px">
                                        {option}
                                    </Button>
                                );
                            }
                        )}
                    </Flex>
                </Flex>
            </Card.Root>
            <SampleTable
                loadingId={loadingId}
                onSelect={onSelect}
                onToggle={onToggle}
                playingId={playingId}
                samples={visible}
                selectedId={selectedId}
            />
        </>
    );
}

function matches(sample: PreparedSample, filter: Filter): boolean {
    if (filter === "review") {
        return SampleUtils.needsReview(sample);
    }

    if (filter === "loops") {
        return sample.type === "loop";
    }

    if (filter === "chops") {
        return sample.type === "chop-source";
    }

    return true;
}

export { SampleBrowser };
