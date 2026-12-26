// @vitest-environment jsdom
import { SongFactory } from "@beets/common/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SamplesService } from "@/services/samples-service";
import { SongsService } from "@/services/songs-service";
import { renderQueryHook, settle } from "@/test/render-query-hook";
import { useSongEditor } from "./use-song-editor";

vi.mock("tone", () => ({}));

describe("useSongEditor", () => {
    beforeEach(() => {
        vi.spyOn(SamplesService, "list").mockResolvedValue([]);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps unsaved edits when a save fails, then saves them", async () => {
        const song = SongFactory.build();
        const onSuccess = vi.fn();

        vi.spyOn(SongsService, "load").mockResolvedValue(song);

        const save = vi
            .spyOn(SongsService, "save")
            .mockRejectedValueOnce(new Error("offline"))
            .mockImplementation(async (edited) => edited);
        const hook = await renderQueryHook(useSongEditor, song.id);

        await settle(() => expect(hook.current.song).toEqual(song));
        await act(async () =>
            hook.current.handleEdit((current) => ({
                ...current,
                title: "Edited",
            }))
        );
        await act(async () => hook.current.handleSave({ onSuccess }));
        await settle(() => expect(hook.current.error).toBe("offline"));
        expect(hook.current.dirty).toBe(true);
        expect(hook.current.song?.title).toBe("Edited");
        expect(onSuccess).not.toHaveBeenCalled();

        await act(async () => hook.current.handleSave({ onSuccess }));
        await settle(() => expect(hook.current.dirty).toBe(false));
        expect(hook.current.error).toBeUndefined();
        expect(save.mock.lastCall?.[0]).toEqual({ ...song, title: "Edited" });
        expect(onSuccess).toHaveBeenCalledOnce();
    });

    it("starts a new song without requesting one", async () => {
        const load = vi.spyOn(SongsService, "load");
        const hook = await renderQueryHook(useSongEditor, undefined);

        expect(hook.current.song?.title).toBe("Untitled song");
        expect(hook.current.dirty).toBe(false);
        expect(load).not.toHaveBeenCalled();
    });

    it("rejects an invalid song ID without requesting it", async () => {
        const load = vi.spyOn(SongsService, "load");
        const hook = await renderQueryHook(useSongEditor, "bad id");

        expect(hook.current.error).toBe("Invalid song ID.");
        expect(load).not.toHaveBeenCalled();
    });
});
