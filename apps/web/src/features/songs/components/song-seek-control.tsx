import { Slider, Text } from "@chakra-ui/react";
import { clamp } from "lodash-es";
import { useRef, useState } from "react";
import type { Player } from "@/audio/player";
import { usePlayerSelector } from "@/hooks/use-player-state";
import { DateUtils } from "@/utilities/date-utils";

type SongSeekControlProps = {
    disabled: boolean;
    durationSeconds: number;
    onSeek: (seconds: number) => void;
    player: null | Player;
    selectedSeconds: number;
};

type SliderFocusChangeDetails = Parameters<
    NonNullable<Slider.RootProps["onFocusChange"]>
>[0];

function SongSeekControl(props: SongSeekControlProps) {
    const { disabled, durationSeconds, onSeek, player, selectedSeconds } =
        props;
    const cancelCommit = useRef(false);
    const pendingSeconds = useRef<number>(undefined);
    const [draftSeconds, setDraftSeconds] = useState<number>();
    const positionSeconds = usePlayerSelector(player, (state) =>
        state.track == null ? selectedSeconds : state.positionSeconds
    );
    const seconds = clamp(draftSeconds ?? positionSeconds, 0, durationSeconds);
    const elapsed = DateUtils.formatTime(seconds);
    const duration = DateUtils.formatTime(durationSeconds);
    // Keep the endpoint on the slider's grid, then clamp it to the exact duration.
    const max = Math.max(0.01, Math.ceil(durationSeconds * 100) / 100);

    function handleFocusChange(parameter: SliderFocusChangeDetails) {
        const { focusedIndex } = parameter;

        if (focusedIndex !== -1) {
            return;
        }

        pendingSeconds.current = undefined;
        setDraftSeconds(undefined);
    }

    function handlePointerCancel(event: React.PointerEvent<HTMLDivElement>) {
        cancelCommit.current =
            event.currentTarget.hasAttribute("data-dragging");
    }

    function handleValueChange(parameter: Slider.ValueChangeDetails) {
        const {
            value: [nextSeconds],
        } = parameter;

        pendingSeconds.current = nextSeconds;
        setDraftSeconds(nextSeconds);
    }

    function handleValueChangeEnd(parameter: Slider.ValueChangeDetails) {
        const { value } = parameter;

        // Keyboard changes can end before Chakra receives the controlled value.
        const nextSeconds = pendingSeconds.current ?? value[0];

        pendingSeconds.current = undefined;
        setDraftSeconds(undefined);

        // The slider also fires its end callback on pointer cancellation.
        if (!cancelCommit.current) {
            onSeek(Math.min(nextSeconds, durationSeconds));
        }

        cancelCommit.current = false;
    }

    return (
        <Slider.Root
            alignItems="center"
            aria-label={["Seek song preview"]}
            disabled={disabled || durationSeconds <= 0}
            flexDirection="row"
            gap="3"
            getAriaValueText={() => `${elapsed} of ${duration}`}
            largeStep={1}
            max={max}
            onFocusChange={handleFocusChange}
            onPointerCancelCapture={handlePointerCancel}
            onValueChange={handleValueChange}
            onValueChangeEnd={handleValueChangeEnd}
            step={0.01}
            value={[seconds === durationSeconds ? max : seconds]}>
            <Slider.Control flex="1" minWidth="0">
                <Slider.Track>
                    <Slider.Range />
                </Slider.Track>
                <Slider.Thumbs />
            </Slider.Control>
            <Text color="muted" fontSize="xs" whiteSpace="nowrap">
                {elapsed} / {duration}
            </Text>
        </Slider.Root>
    );
}

export { SongSeekControl };
