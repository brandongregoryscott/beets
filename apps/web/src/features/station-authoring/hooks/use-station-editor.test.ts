// @vitest-environment jsdom
import { SongFactory, StationSnapshotFactory } from "@beets/common/testing";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaylistsService } from "@/services/playlists-service";
import { SongsService } from "@/services/songs-service";
import { StationsService } from "@/services/stations-service";
import { renderQueryHook, settle } from "@/test/render-query-hook";
import { useStationEditor } from "./use-station-editor";

describe("useStationEditor", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    async function mount() {
        const { playlist, station } = StationSnapshotFactory.build();

        vi.spyOn(PlaylistsService, "list").mockResolvedValue([playlist]);
        vi.spyOn(SongsService, "list").mockResolvedValue([SongFactory.build()]);
        vi.spyOn(StationsService, "list").mockResolvedValue([station]);

        vi.spyOn(PlaylistsService, "save").mockImplementation(
            async (saved) => saved
        );

        const hook = await renderQueryHook(useStationEditor, undefined);

        await settle(() => expect(hook.current.loading).toBe(false));
        await act(async () => hook.current.handleSelect(station.id));

        return { hook, station };
    }

    it("says when only the playlist was saved and can be retried", async () => {
        const { hook, station } = await mount();

        vi.spyOn(StationsService, "save")
            .mockRejectedValueOnce(new Error("Slug is taken."))
            .mockImplementation(async (saved) => saved);

        await act(async () => hook.current.handleSave());
        await settle(() =>
            expect(hook.current.error).toBe(
                "Playlist saved, but the station could not be saved. Slug is taken. Fix the station and save again."
            )
        );

        await act(async () =>
            hook.current.setStation({ ...station, name: "Renamed" })
        );
        await act(async () => hook.current.handleSave());
        await settle(() => expect(hook.current.message).toMatch(/^Saved\./));
        expect(hook.current.error).toBeUndefined();
        expect(hook.current.stations.map(({ name }) => name)).toEqual([
            "Renamed",
        ]);
    });

    it("discards the draft when saved data is reloaded", async () => {
        const { hook, station } = await mount();

        await act(async () =>
            hook.current.setStation({ ...station, name: "Unsaved" })
        );
        await act(async () => hook.current.handleReload());
        await settle(() => expect(hook.current.loading).toBe(false));
        expect(hook.current.station).toBeUndefined();
        expect(hook.current.stations).toEqual([station]);
    });
});
