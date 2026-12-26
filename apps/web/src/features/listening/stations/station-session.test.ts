import {
    SampleFactory,
    SongFactory,
    StationSnapshotFactory,
} from "@beets/common/testing";
import { describe, afterEach, expect, it, vi } from "vitest";
import { SamplesService } from "@/services/samples-service";
import { SongsService } from "@/services/songs-service";
import { StationsService } from "@/services/stations-service";
import { players } from "@/test/mock-player";
import { songTrack } from "@/utilities/song-track";
import { StationSession } from "./station-session";

vi.mock("@/audio/player", async () => ({
    Player: (await import("@/test/mock-player")).MockPlayer,
}));

describe("StationSession", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        players.length = 0;
    });

    it("does not allocate a Player or publish when station loading finishes after cleanup", async () => {
        const pending =
            Promise.withResolvers<
                ReturnType<typeof StationSnapshotFactory.build>
            >();

        vi.spyOn(StationsService, "load").mockReturnValue(pending.promise);

        const session = new StationSession();
        const publish = vi.fn();
        const started = session.start("test", publish);

        session.stop();
        pending.resolve(StationSnapshotFactory.build());
        await started;
        expect(players).toHaveLength(0);
        expect(publish).not.toHaveBeenCalled();
    });

    it("publishes load failures instead of leaving a loading screen", async () => {
        vi.spyOn(StationsService, "load").mockRejectedValue(
            new Error("station unavailable")
        );

        const publish = vi.fn();

        await new StationSession().start("test", publish);
        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({
                error: "Error: station unavailable",
                player: null,
            })
        );
    });

    it("loads database Songs and supplies API timing to its Player", async () => {
        const snapshot = StationSnapshotFactory.build({
            samples: [SampleFactory.build()],
            songs: [SongFactory.build()],
        });

        vi.spyOn(StationsService, "load").mockResolvedValue(snapshot);

        const session = new StationSession();
        const publish = vi.fn();

        await session.start("test", publish);

        const tracks = snapshot.songs.map((song) =>
            songTrack(song, snapshot.samples)
        );

        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({ player: players[0], tracks })
        );
        expect(players[0].addToPlaylist.mock.calls).toEqual(
            tracks.map((track) => [track])
        );
        session.stop();
        session.stop();
        expect(players[0].stop).toHaveBeenCalledOnce();
    });

    it("treats an empty database playlist as a loaded empty station", async () => {
        const snapshot = StationSnapshotFactory.build();

        snapshot.playlist.songIds = [];
        snapshot.songs = [];
        vi.spyOn(StationsService, "load").mockResolvedValue(snapshot);

        const publish = vi.fn();

        await new StationSession().start("test", publish);
        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({
                isMissing: false,
                player: players[0],
                tracks: [],
            })
        );
    });

    it("loads an individual saved Song independently of a station playlist", async () => {
        const song = SongFactory.build();
        const samples = [SampleFactory.build()];
        const load = vi.spyOn(SongsService, "load").mockResolvedValue(song);

        vi.spyOn(SamplesService, "list").mockResolvedValue(samples);

        const station = vi.spyOn(StationsService, "load");
        const publish = vi.fn();

        await new StationSession().start("test", publish, song.id);
        expect(load).toHaveBeenCalledWith(song.id, expect.any(AbortSignal));
        expect(station).not.toHaveBeenCalled();
        expect(players[0].addToPlaylist).toHaveBeenCalledExactlyOnceWith(
            songTrack(song, samples)
        );
    });

    it("reports unknown stations as missing without allocating a Player", async () => {
        vi.spyOn(StationsService, "load").mockRejectedValue(
            Object.assign(new Error("Station not found"), {
                name: "ERROR_NOT_FOUND",
            })
        );

        const publish = vi.fn();

        await new StationSession().start("missing", publish);
        expect(players).toHaveLength(0);
        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({ isMissing: true })
        );
    });
});
