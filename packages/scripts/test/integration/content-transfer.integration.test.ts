import { execFile } from "node:child_process";
import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { describe, afterAll, beforeAll, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";

let source: Awaited<ReturnType<typeof startPocketBase>>;

let target: Awaited<ReturnType<typeof startPocketBase>>;

let bundle: string;

const sampleId = "sample000000001";

const songId = "song00000000001";

const playlistId = "playlist0000001";

const stationId = "station00000001";

const bytes = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);

const epochMs = 1700000000000;

const script = resolve(import.meta.dirname, "../../bin/run.js");

function cli(database: typeof source, ...args: string[]) {
    return promisify(execFile)(
        process.execPath,
        [script, ...args, "--url", database.url],
        {
            env: {
                ...process.env,
                POCKETBASE_SUPERUSER_EMAIL: database.credentials.email,
                POCKETBASE_SUPERUSER_PASSWORD: database.credentials.password,
            },
        }
    );
}

describe("beets export-content and import-content", () => {
    beforeAll(async () => {
        source = await startPocketBase();
        target = await startPocketBase();
        bundle = resolve(source.directory, "exported");

        const sample = {
            audio: new File([bytes], "kick.mp3", { type: "audio/mpeg" }),
            id: sampleId,
            metadata: {
                bars: null,
                duration: 0.5,
                fit: "one-shot",
                fitConfidence: 1,
                fitStrategy: "trim-fade",
                key: null,
                keyConfidence: 0,
                mode: null,
                role: "kick",
                tags: [],
                type: "one-shot",
            },
            name: "test/kick",
        };

        await source.client.collection("samples").create(sample);
        await source.client
            .collection("samples")
            .create({ ...sample, id: "sample000000002", name: "unused/kick" });

        const definition = {
            ambience: [{ fadeSeconds: 0.01, gain: 0.2, sampleId }],
            beatsPerBar: 4,
            bpm: 90,
            fadeOutSeconds: 1,
            key: "C",
            layers: [
                {
                    events: [
                        {
                            atBeat: 0,
                            durationSeconds: 0.4,
                            fadeInSeconds: 0,
                            fadeOutSeconds: 0.01,
                            id: "event-1",
                            offsetSeconds: 0,
                            playbackRate: 1,
                            sampleId,
                            velocity: 0.8,
                        },
                    ],
                    gain: 0.5,
                    id: "drums",
                    name: "Drums",
                },
            ],
            lengthBeats: 8,
            mode: "minor",
            schemaVersion: 1,
            sections: [],
        };

        await source.client.collection("songs").create({
            definition,
            id: songId,
            samples: [sampleId],
            title: "Finished song",
        });
        await source.client.collection("songs").create({
            definition,
            id: "song00000000002",
            samples: [sampleId],
            title: "Unlisted song",
        });
        await source.client.collection("playlists").create({
            id: playlistId,
            name: "Playlist",
            songIds: [songId, songId],
        });
        await source.client.collection("stations").create({
            epochMs,
            id: stationId,
            name: "Station",
            playlist: playlistId,
            slug: "boombap",
        });
        await source.client
            .collection("songStats")
            .create({ likes: 99, songId: songId });
        await target.client
            .collection("songStats")
            .create({ likes: 7, listens: 42, songId: songId });
    }, 20000);

    afterAll(async () => {
        await target?.stop();
        await source?.stop();
    });

    it("exports selected dependency closure with audio and no storage URLs or statistics", async () => {
        await cli(
            source,
            "export-content",
            "--stations",
            "boombap",
            "--out",
            bundle
        );

        const manifest = JSON.parse(
            await readFile(resolve(bundle, "manifest.json"), "utf8")
        );

        expect(manifest.samples).toHaveLength(1);
        expect(manifest.songs).toHaveLength(1);
        expect(manifest.playlists[0].songIds).toEqual([songId, songId]);
        expect(manifest.stations[0]).toMatchObject({
            epochMs,
            id: stationId,
            playlistId,
        });
        expect(manifest).not.toHaveProperty("songStats");
        expect(JSON.stringify(manifest)).not.toContain(source.url);
        expect(
            new Uint8Array(
                await readFile(resolve(bundle, manifest.samples[0].audio))
            )
        ).toEqual(bytes);
        await expect(
            cli(
                source,
                "export-content",
                "--stations",
                "boombap",
                "--out",
                bundle
            )
        ).rejects.toThrow();
        await expect(
            cli(
                source,
                "export-content",
                "--stations",
                "missing",
                "--out",
                resolve(source.directory, "missing")
            )
        ).rejects.toThrow(/Station selector/);
    });

    it("previews without writing, imports preserving references and skips repeated imports", async () => {
        expect(
            (await cli(target, "import-content", "--from", bundle)).stdout
        ).toContain("Preview only");
        expect(await target.client.collection("samples").getFullList()).toEqual(
            []
        );
        await cli(target, "import-content", "--from", bundle, "--apply");

        const sample = await target.client
            .collection("samples")
            .getOne(sampleId);
        const audio = await fetch(
            target.client.files.getURL(sample, sample.audio)
        );

        expect(new Uint8Array(await audio.arrayBuffer())).toEqual(bytes);
        expect(
            await target.client.collection("songs").getOne(songId)
        ).toMatchObject({ samples: [sampleId], title: "Finished song" });
        expect(
            await target.client.collection("playlists").getOne(playlistId)
        ).toMatchObject({ songIds: [songId, songId] });
        expect(
            await target.client.collection("stations").getOne(stationId)
        ).toMatchObject({ epochMs, playlist: playlistId });

        const stats = await target.client.collection("songStats").getFullList();

        expect(stats).toHaveLength(1);
        expect(stats[0]).toMatchObject({ likes: 7, listens: 42 });

        const again = await cli(
            target,
            "import-content",
            "--from",
            bundle,
            "--apply"
        );

        expect(again.stdout).not.toContain("create ");
        expect(again.stdout).not.toContain("update ");
        expect(
            await target.client.collection("samples").getOne(sampleId)
        ).toEqual(sample);
        expect(
            await target.client.collection("songStats").getFullList()
        ).toEqual(stats);
    });

    it("resumes a partially populated destination without duplicating completed dependencies", async () => {
        await target.client.collection("stations").delete(stationId);
        await target.client.collection("playlists").delete(playlistId);

        const resumed = await cli(
            target,
            "import-content",
            "--from",
            bundle,
            "--apply"
        );

        expect(resumed.stdout).toContain(`skip samples/${sampleId}`);
        expect(resumed.stdout).toContain(`skip songs/${songId}`);
        expect(resumed.stdout).toContain(
            `create playlists/${playlistId} complete`
        );
        expect(resumed.stdout).toContain(
            `create stations/${stationId} complete`
        );
        expect(
            await target.client.collection("samples").getFullList()
        ).toHaveLength(1);
        expect(
            await target.client.collection("songs").getFullList()
        ).toHaveLength(1);
    });

    it("updates saved content, retains unrelated records and never replaces existing sample audio", async () => {
        const path = resolve(bundle, "manifest.json");
        const manifest = JSON.parse(await readFile(path, "utf8"));

        manifest.songs[0].title = "Edited locally";
        manifest.playlists[0].songIds = [songId];
        manifest.stations[0].name = "New name";
        await writeFile(path, JSON.stringify(manifest));
        // Existing sample IDs represent immutable audio; no byte comparison or replacement.
        await writeFile(
            resolve(bundle, manifest.samples[0].audio),
            "changed local bytes"
        );

        const sample = await target.client
            .collection("samples")
            .getOne(sampleId);

        await target.client
            .collection("playlists")
            .create({ id: "playlist0000002", name: "Keep me", songIds: [] });
        await cli(target, "import-content", "--from", bundle, "--apply");
        expect(
            await target.client.collection("songs").getOne(songId)
        ).toMatchObject({ title: "Edited locally" });
        expect(
            await target.client.collection("stations").getOne(stationId)
        ).toMatchObject({ epochMs, name: "New name" });
        expect(
            await target.client.collection("playlists").getOne(playlistId)
        ).toMatchObject({ songIds: [songId] });
        expect(
            await target.client
                .collection("playlists")
                .getOne("playlist0000002")
        ).toMatchObject({ name: "Keep me" });
        expect(
            await target.client.collection("samples").getOne(sampleId)
        ).toEqual(sample);
        expect(
            new Uint8Array(
                await (
                    await fetch(
                        target.client.files.getURL(sample, sample.audio)
                    )
                ).arrayBuffer()
            )
        ).toEqual(bytes);
    });

    it("detects destination conflicts and missing files before any content writes", async () => {
        const path = resolve(bundle, "manifest.json");
        const original = await readFile(path, "utf8");
        const manifest = JSON.parse(original);

        manifest.songs[0].title = "Must not be written";
        manifest.samples[0].metadata.duration = 0.7;
        await writeFile(path, JSON.stringify(manifest));
        await expect(
            cli(target, "import-content", "--from", bundle, "--apply")
        ).rejects.toThrow(/immutable/);
        manifest.samples[0].metadata.duration = 0.5;
        manifest.stations[0].id = "station00000002";
        await writeFile(path, JSON.stringify(manifest));
        await expect(
            cli(target, "import-content", "--from", bundle, "--apply")
        ).rejects.toThrow(/slug/);
        manifest.stations[0].id = stationId;
        manifest.samples[0].id = "sample000000003";
        // Break references intentionally: validation occurs before any destination writes.
        await writeFile(path, JSON.stringify(manifest));
        await expect(
            cli(target, "import-content", "--from", bundle, "--apply")
        ).rejects.toThrow(/sample/);
        await writeFile(path, original);
        await rm(resolve(bundle, `audio/${sampleId}.mp3`));
        await expect(
            cli(target, "import-content", "--from", bundle, "--apply")
        ).rejects.toThrow(/ENOENT/);
        expect(
            await target.client.collection("songs").getOne(songId)
        ).toMatchObject({ title: "Edited locally" });
    });

    it("exports all authored content including songs and samples outside station playlists", async () => {
        const all = resolve(source.directory, "all");

        await cli(source, "export-content", "--all", "--out", all);

        const manifest = JSON.parse(
            await readFile(resolve(all, "manifest.json"), "utf8")
        );

        expect(manifest.samples).toHaveLength(2);
        expect(manifest.songs).toHaveLength(2);
    });
});
