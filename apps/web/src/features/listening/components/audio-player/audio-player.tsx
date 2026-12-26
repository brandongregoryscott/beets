import type { CompiledTrack } from "@beets/common";
import { Button, Card, Flex, Stack } from "@chakra-ui/react";
import { isEmpty } from "lodash-es";
import { useEffect } from "react";
import type { Player } from "@/audio/player";
import { HeadphonesIcon, LoadingBar, NumericLabel } from "@/components";
import { DEFAULT_STATION_ID } from "@/constants";
import { usePlayerState } from "@/hooks/use-player-state";
import { useIsDebug } from "../../hooks/use-is-debug";
import { useListenerCount } from "../../hooks/use-listener-count";
import { useSongStats } from "../../hooks/use-song-stats";
import { AudioPlayerControls } from "./audio-player-controls";
import { AudioPlayerTimeline } from "./audio-player-timeline";
import { DebugPanel } from "./debug-panel/debug-panel";
import { getPlaybackPresentation } from "./playback-presentation";
import { Visualizer } from "./visualizer";

type AudioPlayerProps = {
    mode?: AudioPlayerMode;
    player: null | Player;

    /** Which station's listener count to show */
    stationId?: string;

    tracks: CompiledTrack[];
};

type AudioPlayerMode = "debug" | "station";

function AudioPlayer(props: AudioPlayerProps) {
    const {
        mode = "station",
        player,
        stationId = DEFAULT_STATION_ID,
        tracks,
    } = props;
    const isDebugMode = mode === "debug";
    const state = usePlayerState(player);
    const { error: playbackError, isPlaying } = state;
    const isDebug = useIsDebug() || isDebugMode;

    const listenerCount = useListenerCount(stationId);
    const current = state.track ?? (isDebugMode ? tracks[0] : null) ?? null;
    const position = {
        currentTrack: current,
        durationSeconds: current?.durationSeconds ?? 0,
        nowMs: state.nowMs,
        offsetSeconds: state.positionSeconds,
    };
    const { currentTrack } = position;

    const {
        disliked,
        error: feedbackError,
        handleDislike,
        handleLike,
        liked,
        stats,
    } = useSongStats(currentTrack?.id);

    useEffect(() => {
        if (player == null || isEmpty(tracks)) {
            return;
        }

        if (player.currentTrack != null) {
            return;
        }

        if (isDebugMode) {
            void player.initAtTrackTime(0, 0);

            return;
        }

        void player.startStation();
    }, [isDebugMode, player, tracks]);

    const presentation = getPlaybackPresentation(position);
    const errorMessage = playbackError?.message ?? feedbackError;

    const handleToggle = () => {
        void player?.toggle();
    };

    const loadingContent =
        errorMessage == null ? (
            <LoadingBar />
        ) : (
            <Stack gap={3}>
                <Flex role="alert">{errorMessage}</Flex>
                <Button onClick={handleToggle}>Retry</Button>
            </Stack>
        );

    return (
        <>
            <Card.Root
                display="flex"
                flexDirection="column"
                gap="16px"
                height="420px"
                justifyContent={
                    currentTrack == null ? "center" : "space-between"
                }
                marginBottom="4"
                maxWidth="420px"
                padding="4"
                width="100%">
                {currentTrack == null ? (
                    loadingContent
                ) : (
                    <>
                        <Stack alignItems="center" gap={1}>
                            <h3>{currentTrack.title}</h3>
                            <Flex alignItems="center" gap={1}>
                                <HeadphonesIcon size={14} />
                                <NumericLabel>
                                    {listenerCount} listening
                                </NumericLabel>
                            </Flex>
                        </Stack>
                        <Visualizer isPlaying={isPlaying} />
                        <Stack gap={4}>
                            {errorMessage != null && (
                                <Flex fontSize="12px" role="alert">
                                    {errorMessage}
                                </Flex>
                            )}
                            <AudioPlayerControls
                                disliked={disliked}
                                isPlaying={isPlaying}
                                liked={liked}
                                onDislike={handleDislike}
                                onLike={handleLike}
                                onPlayToggle={handleToggle}
                                stats={stats}
                            />
                            <AudioPlayerTimeline
                                isDebug={isDebug}
                                isPlaying={isPlaying}
                                presentation={presentation}
                            />
                        </Stack>
                    </>
                )}
            </Card.Root>
            {isDebug && currentTrack != null && (
                <DebugPanel
                    endsAt={presentation.endsAt}
                    fadeStartsAt={presentation.fadeStartsAt}
                    nowFormatted={presentation.nowFormatted}
                    startedAt={presentation.startedAt}
                    track={currentTrack}
                    trackLength={presentation.trackLengthSeconds}
                />
            )}
        </>
    );
}

export { AudioPlayer };
