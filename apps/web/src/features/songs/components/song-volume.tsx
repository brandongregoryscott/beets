import { Slider, Text } from "@chakra-ui/react";

type SongVolumeProps = {
    compact?: boolean;
    gain: number;
    label: string;
    onChange: (gain: number) => void;
};

function SongVolume(props: SongVolumeProps) {
    const { compact = false, gain, label, onChange } = props;
    const volume = `${Math.round(gain * 100)}%`;

    function handleValueChange(parameter: Slider.ValueChangeDetails) {
        const { value } = parameter;

        return onChange(value[0]);
    }

    return (
        <Slider.Root
            alignItems="center"
            aria-label={[label]}
            flexDirection="row"
            gap="2"
            getAriaValueText={() => volume}
            max={1}
            onValueChange={handleValueChange}
            step={0.01}
            value={[gain]}>
            {!compact && (
                <Slider.Label aria-label={label} fontWeight="normal">
                    Volume
                </Slider.Label>
            )}
            <Slider.Control
                flex={compact ? "1" : undefined}
                minWidth="0"
                width={compact ? "auto" : "100px"}>
                <Slider.Track>
                    <Slider.Range />
                </Slider.Track>
                <Slider.Thumbs />
            </Slider.Control>
            <Text
                as="output"
                color="muted"
                flexShrink="0"
                fontSize="xs"
                width={compact ? "8" : "10"}>
                {volume}
            </Text>
        </Slider.Root>
    );
}

export { SongVolume };
