import type { SongStats } from "@beets/common";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SongStatsService } from "../services/song-stats-service";

type UseSongStatsResult = {
    disliked: boolean;
    error?: string;
    handleDislike: () => void;
    handleLike: () => void;
    liked: boolean;
    stats: SongStats;
};

type Overrides = {
    disliked?: boolean;
    error?: string;
    liked?: boolean;
    songId: string | undefined;
};

function useSongStats(songId: string | undefined): UseSongStatsResult {
    const queryClient = useQueryClient();
    const [overrides, setOverrides] = useState<Overrides>({
        songId: undefined,
    });

    const activeOverrides =
        overrides.songId === songId ? overrides : { songId };

    const stored = useMemo(() => {
        if (songId == null) {
            return { disliked: false, liked: false };
        }

        const { disliked, liked } = SongStatsService.getInteraction(songId);

        return { disliked, liked };
    }, [songId]);

    const { data: stats = SongStatsService.DEFAULT_STATS, error: statsError } =
        useQuery({
            enabled: songId != null,
            queryFn: (parameter) => {
                const { signal } = parameter;

                return SongStatsService.getStats(songId ?? "", signal);
            },
            queryKey: songStatsQueryKey(songId ?? ""),
        });

    // Reconnects and committed changes invalidate the custom API snapshot.
    useEffect(() => {
        if (songId == null) {
            return;
        }

        return SongStatsService.subscribe(songId, () => {
            void queryClient.invalidateQueries({
                queryKey: songStatsQueryKey(songId),
            });
        });
    }, [queryClient, songId]);

    const {
        error: listenError,
        mutate: listen,
        variables: listenSongId,
    } = useMutation({
        mutationFn: (id: string) => SongStatsService.listen(id),
    });

    const { mutate: like } = useMutation({
        mutationFn: (id: string) => SongStatsService.like(id),
        onError: (error, id) =>
            setOverrides((current) =>
                current.songId === id
                    ? { ...current, error: error.message, liked: false }
                    : current
            ),
        onSuccess: (_result, id) => {
            void queryClient.invalidateQueries({
                queryKey: songStatsQueryKey(id),
            });
        },
    });

    const { mutate: dislike } = useMutation({
        mutationFn: (id: string) => SongStatsService.dislike(id),
        onError: (error, id) =>
            setOverrides((current) =>
                current.songId === id
                    ? { ...current, disliked: false, error: error.message }
                    : current
            ),
        onSuccess: (_result, id) => {
            void queryClient.invalidateQueries({
                queryKey: songStatsQueryKey(id),
            });
        },
    });

    useEffect(() => {
        if (songId == null) {
            return;
        }

        listen(songId);
    }, [listen, songId]);

    const liked = activeOverrides.liked ?? stored.liked;
    const disliked = activeOverrides.disliked ?? stored.disliked;

    const handleLike = useCallback(() => {
        if (songId == null || liked) {
            return;
        }

        setOverrides((prev) => optimisticFeedback(prev, songId, "liked"));

        like(songId);
    }, [like, liked, songId]);

    const handleDislike = useCallback(() => {
        if (songId == null || disliked) {
            return;
        }

        setOverrides((prev) => optimisticFeedback(prev, songId, "disliked"));

        dislike(songId);
    }, [dislike, disliked, songId]);

    return {
        disliked,
        error:
            activeOverrides.error ??
            (listenSongId === songId ? listenError?.message : undefined) ??
            statsError?.message,
        handleDislike,
        handleLike,
        liked,
        stats,
    };
}

function songStatsQueryKey(songId: string) {
    return ["songStats", songId];
}

function optimisticFeedback(
    previous: Overrides,
    songId: string,
    interaction: "disliked" | "liked"
): Overrides {
    return {
        ...(previous.songId === songId ? previous : {}),
        error: undefined,
        [interaction]: true,
        songId,
    };
}

export { optimisticFeedback, useSongStats };
