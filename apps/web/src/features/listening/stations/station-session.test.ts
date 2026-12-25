import { SampleFactory } from "@beets/common/testing";
import { describe, afterEach, expect, it, vi } from "vitest";
import { SamplesService } from "@/services/samples-service";
import { SongsService } from "@/services/songs-service";
import {
    StationMissingError,
    StationsService,
} from "@/services/stations-service";
import { SongFactory, StationSnapshotFactory } from "@/test/factories";
import { songTrack } from "@/utilities/song-track";
import { StationSession } from "./station-session";

const players = vi.hoisted(
    () =>
        [] as {
            addToPlaylist: ReturnType<typeof vi.fn>;
            stop: ReturnType<typeof vi.fn>;
        }[]
);

vi.mock("@/audio/player", () => ({
    Player: class {
        addToPlaylist = vi.fn();

        getSnapshot = () => ({ isPlaying: false, positionSeconds: 0 });

        stop = vi.fn();

        subscribe = vi.fn(() => () => {});

        constructor() {
            players.push(this);
        }
    },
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
        const snapshot = StationSnapshotFactory.build();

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
            new StationMissingError()
        );

        const publish = vi.fn();

        await new StationSession().start("missing", publish);
        expect(players).toHaveLength(0);
        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({ isMissing: true })
        );
    });
});
