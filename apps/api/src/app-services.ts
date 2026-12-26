import type { INestApplication } from "@nestjs/common";
import { PlaylistController } from "./playlists/playlist-controller.js";
import { PlaylistService } from "./playlists/playlist-service.js";
import { PocketbaseChangeFeed } from "./realtime/pocketbase-change-feed.js";
import { StreamsController } from "./realtime/streams-controller.js";
import { ApiMetrics } from "./runtime/api-metrics.js";
import { SampleController } from "./samples/sample-controller.js";
import { SampleService } from "./samples/sample-service.js";
import { FeedbackLimiter } from "./song-stats/feedback-limiter.js";
import { SongStatsController } from "./song-stats/song-stats-controller.js";
import { SongStatsService } from "./song-stats/song-stats-service.js";
import { SongController } from "./songs/song-controller.js";
import { SongService } from "./songs/song-service.js";
import { StationController } from "./stations/station-controller.js";
import { StationService } from "./stations/station-service.js";

/** Named access to application-scoped providers for runtime lifecycle and diagnostics. */
function getAppServices(app: INestApplication) {
    return {
        feed: app.get(PocketbaseChangeFeed),
        limiter: app.get(FeedbackLimiter),
        metrics: app.get(ApiMetrics),
        playlistController: app.get(PlaylistController),
        playlists: app.get(PlaylistService),
        sampleController: app.get(SampleController),
        samples: app.get(SampleService),
        songController: app.get(SongController),
        songs: app.get(SongService),
        songStats: app.get(SongStatsService),
        songStatsController: app.get(SongStatsController),
        stationController: app.get(StationController),
        stations: app.get(StationService),
        streams: app.get(StreamsController),
    };
}

// eslint-disable-next-line collation/export-matches-filename
export { getAppServices };
