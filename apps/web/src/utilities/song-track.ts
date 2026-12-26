import type {
    Sample,
    Song,
    SongPlaybackOptions,
    CompiledTrack,
} from "@beets/common";
import { TrackCompiler } from "@beets/common";
import { SampleUtils } from "@/utilities/sample-utils";

/** Adapt a saved Song to the existing audio engine without regeneration. */
function songTrack(
    song: Song,
    samples: Sample[],
    options?: SongPlaybackOptions
): CompiledTrack {
    const playback = TrackCompiler.compileSong(song, options);
    const byId = new Map(samples.map((sample) => [sample.id, sample]));
    const assets = Object.fromEntries(
        playback.sampleIds.map((id) => {
            const sample = byId.get(id);

            if (sample == null) {
                throw new Error(`Missing sample: ${id}`);
            }

            return [id, SampleUtils.forPlayback(sample)];
        })
    );

    return { ...playback, assets };
}

export { songTrack };
