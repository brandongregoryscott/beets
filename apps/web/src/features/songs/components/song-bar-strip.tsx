import type { SongDefinition } from "@beets/common";
import { Button, Flex, Text } from "@chakra-ui/react";
import { memo, useEffect, useRef } from "react";

type SongBarStripProps = {
    bar: number;
    barCount: number;
    disabled: boolean;
    onSelect: (bar: number) => void;
    sections: SongDefinition["sections"];
};

const SongBarStrip = memo(function SongBarStrip(props: SongBarStripProps) {
    const { bar, barCount, disabled, onSelect, sections } = props;
    const barStrip = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const strip = barStrip.current;
        const selected = strip?.querySelector('[aria-pressed="true"]');

        if (strip == null || selected == null) {
            return;
        }

        const bounds = strip.getBoundingClientRect();
        const button = selected.getBoundingClientRect();

        if (button.left < bounds.left) {
            strip.scrollLeft += button.left - bounds.left;

            return;
        }

        if (button.right > bounds.right) {
            strip.scrollLeft += button.right - bounds.right;
        }
    }, [bar]);

    return (
        <Flex
            aria-label="Song bars"
            as="nav"
            background="gray.100"
            gap="3"
            overflowX="auto"
            padding="4"
            ref={barStrip}>
            {Array.from({ length: barCount }, (_unused, index) => {
                const barSection = sections.find(
                    (entry) =>
                        index * 4 >= entry.startBeat &&
                        index * 4 < entry.startBeat + entry.lengthBeats
                );

                function handleSelectBar() {
                    onSelect(index);
                }

                return (
                    <Button
                        alignItems="start"
                        aria-label={`Edit bar ${index + 1}`}
                        aria-pressed={index === bar}
                        disabled={disabled}
                        flexDirection="column"
                        flexShrink="0"
                        gap="1"
                        height="auto"
                        key={index}
                        onClick={handleSelectBar}
                        padding="2"
                        size="sm"
                        variant={index === bar ? "solid" : "outline"}
                        width="20">
                        <Text
                            as="span"
                            fontSize="2xs"
                            maxWidth="full"
                            truncate={true}>
                            {barSection?.name ?? "Bar"}
                        </Text>
                        <Text as="span">{formatBarNumber(index + 1)}</Text>
                    </Button>
                );
            })}
        </Flex>
    );
});

function formatBarNumber(bar: number): string {
    return `${bar}`.padStart(2, "0");
}

export { SongBarStrip };
