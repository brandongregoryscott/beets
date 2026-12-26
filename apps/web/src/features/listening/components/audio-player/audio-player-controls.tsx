import type { SongStats } from "@beets/common";
import { Button, Flex } from "@chakra-ui/react";
import {
    DislikeIcon,
    LikeIcon,
    NumericLabel,
    PauseIcon,
    PlayIcon,
} from "@/components";

type AudioPlayerControlsProps = {
    disliked: boolean;
    isPlaying: boolean;
    liked: boolean;
    onDislike: () => void;
    onLike: () => void;
    onPlayToggle: () => void;
    stats: SongStats;
};

function AudioPlayerControls(props: AudioPlayerControlsProps) {
    const {
        disliked,
        isPlaying,
        liked,
        onDislike,
        onLike,
        onPlayToggle,
        stats,
    } = props;

    return (
        <Flex alignItems="center" gap={4} justifyContent="center">
            <Button
                aria-label="Dislike song"
                disabled={disliked || liked}
                onClick={onDislike}
                padding={3}>
                <Flex alignItems="center" gap={1}>
                    <DislikeIcon />
                    <NumericLabel>{stats.dislikes}</NumericLabel>
                </Flex>
            </Button>
            <Button
                aria-label={isPlaying ? "Pause" : "Play"}
                onClick={onPlayToggle}>
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
            </Button>
            <Button
                aria-label="Like song"
                disabled={liked || disliked}
                onClick={onLike}
                padding={3}>
                <Flex alignItems="center" gap={1}>
                    <LikeIcon />
                    <NumericLabel>{stats.likes}</NumericLabel>
                </Flex>
            </Button>
        </Flex>
    );
}

export { AudioPlayerControls };
