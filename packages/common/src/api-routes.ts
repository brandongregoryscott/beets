import type { FeedbackAction } from "./types/index.js";

/** Origin-independent route templates and encoded client paths. */
class ApiRoutes {
    static readonly Health = "/health";

    static readonly ListenerCount = "/listeners/count";

    static readonly ListenerEvents = "/listeners/events";

    static readonly Playlists = "/playlists";

    static readonly Ready = "/ready";

    static readonly SampleAudio = "/samples/:sampleId/audio";

    static readonly Samples = "/samples";

    static readonly SavePlaylist = "/admin/playlists/:playlistId";

    static readonly SaveSong = "/admin/songs/:songId";

    static readonly SaveStation = "/admin/stations/:stationId";

    static readonly Song = "/songs/:songId";

    static readonly Songs = "/songs";

    static readonly SongStats = "/song-stats/:songId";

    static readonly SongStatsEvents = "/song-stats/:songId/events";

    static readonly Station = "/stations/:stationId";

    static readonly StationPosition = "/stations/:stationId/position";

    static readonly Stations = "/stations";

    static listenerCount(stationId?: string): string {
        return stationId == null
            ? this.ListenerCount
            : `${this.ListenerCount}?station=${encodeURIComponent(stationId)}`;
    }

    static listenerEvents(stationId: string): string {
        return `${this.ListenerEvents}?station=${encodeURIComponent(stationId)}`;
    }

    static sampleAudio(sampleId: string): string {
        return this.SampleAudio.replace(
            ":sampleId",
            encodeURIComponent(sampleId)
        );
    }

    static savePlaylist(id: string): string {
        return this.SavePlaylist.replace(":playlistId", encodeURIComponent(id));
    }

    static saveSong(songId: string): string {
        return this.SaveSong.replace(":songId", encodeURIComponent(songId));
    }

    static saveStation(id: string): string {
        return this.SaveStation.replace(":stationId", encodeURIComponent(id));
    }

    static song(songId: string): string {
        return this.Song.replace(":songId", encodeURIComponent(songId));
    }

    static songStats(songId: string): string {
        return this.SongStats.replace(":songId", encodeURIComponent(songId));
    }

    static songStatsEvents(songId: string): string {
        return this.SongStatsEvents.replace(
            ":songId",
            encodeURIComponent(songId)
        );
    }

    static songStatsFeedback(songId: string, action: FeedbackAction): string {
        return `${this.songStats(songId)}/${action}`;
    }

    static songStatsFeedbackRoute(action: FeedbackAction): string {
        return `${this.SongStats}/${action}`;
    }

    static station(stationId: string): string {
        return this.Station.replace(
            ":stationId",
            encodeURIComponent(stationId)
        );
    }

    static stationPosition(stationId: string): string {
        return this.StationPosition.replace(
            ":stationId",
            encodeURIComponent(stationId)
        );
    }
}

export { ApiRoutes };
