import type { SampleMetadata, SongDefinition } from "@beets/common";
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startPocketBase } from "../../../../pocketbase/test/pocketbase-test-server.mjs";

const root = resolve(import.meta.dirname, "../..");

const bytes = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);

const metadata: SampleMetadata = {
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
};

let fixture: Awaited<ReturnType<typeof startPocketBase>>;

function createSample(name: string) {
    return fixture.client.collection("samples").create({
        audio: new File([bytes], "sample.mp3", { type: "audio/mpeg" }),
        metadata,
        name,
    });
}

async function uploadSamples(
    prepared: Record<string, unknown>,
    options: string[] = []
) {
    const library = join(fixture.directory, "prepared.json");

    await writeFile(library, JSON.stringify(prepared));

    return promisify(execFile)(
        process.execPath,
        [
            resolve(root, "bin/run.js"),
            "upload-samples",
            "--library",
            library,
            "--audio-dir",
            fixture.directory,
            ...options,
        ],
        {
            cwd: root,
            env: {
                ...process.env,
                POCKETBASE_SUPERUSER_EMAIL: fixture.credentials.email,
                POCKETBASE_SUPERUSER_PASSWORD: fixture.credentials.password,
                POCKETBASE_URL: fixture.url,
            },
        }
    );
}

describe("beets upload-samples", () => {
    beforeEach(async () => {
        fixture = await startPocketBase();
    }, 15000);

    afterEach(async () => {
        await fixture?.stop();
    });

    it("creates missing samples, skips existing names, and prunes only unreferenced absent samples", async () => {
        const existing = await createSample("test/drums/kick");
        const unused = await createSample("test/drums/unused");
        const event = await createSample("test/drums/event");
        const ambience = await createSample("test/ambience/bed");
        const songs = fixture.client.collection("songs");
        const definition: SongDefinition = {
            ambience: [{ fadeSeconds: 0, gain: 1, sampleId: ambience.id }],
            beatsPerBar: 4,
            bpm: 90,
            fadeOutSeconds: 0,
            key: "C",
            layers: [
                {
                    events: [
                        {
                            atBeat: 0,
                            fadeInSeconds: 0,
                            fadeOutSeconds: 0,
                            id: "event",
                            offsetSeconds: 0,
                            playbackRate: 1,
                            sampleId: event.id,
                            velocity: 1,
                        },
                    ],
                    gain: 1,
                    id: "drums",
                    name: "Drums",
                    sampleGains: { [unused.id]: 1 },
                },
            ],
            lengthBeats: 4,
            mode: "minor",
            schemaVersion: 1,
            sections: [],
        };
        const firstSong = await songs.create({
            definition,
            title: "First song",
        });
        const secondSong = await songs.create({
            definition: { ...definition, ambience: [] },
            title: "Second song",
        });
        const audio = join(fixture.directory, "snare.mp3");
        const changedAudio = "deliberately changed local bytes";
        const prepared = {
            "test/drums/kick": { ...metadata, file: "kick.mp3" },
            "test/drums/snare": {
                ...metadata,
                file: "snare.mp3",
                id: "test/drums/snare",
                role: "snare",
            },
        };

        await writeFile(audio, bytes);

        const { stdout } = await uploadSamples(prepared);
        const samples = fixture.client.collection("samples");
        const uploaded = await samples.getFirstListItem(
            'name="test/drums/snare"'
        );

        expect(stdout).toBe(
            "Samples uploaded: 1, skipped: 1, deleted: 1, retained: 2\n"
        );
        expect(
            new Set((await samples.getFullList()).map(({ id }) => id))
        ).toEqual(new Set([ambience.id, event.id, existing.id, uploaded.id]));
        expect(await songs.getOne(firstSong.id)).toEqual(firstSong);
        expect(await songs.getOne(secondSong.id)).toEqual(secondSong);
        expect(uploaded.metadata).not.toHaveProperty("file");
        expect(uploaded.metadata).not.toHaveProperty("id");

        await writeFile(audio, changedAudio);

        const repeated = await uploadSamples(prepared, ["--verbose"]);

        expect(repeated.stdout).toContain("Skipped test/drums/snare");
        expect(repeated.stdout).toContain(
            `Retained test/drums/event (${event.id}); referenced by "First song" (${firstSong.id}), "Second song" (${secondSong.id}).`
        );
        expect(repeated.stdout).toContain(
            `Retained test/ambience/bed (${ambience.id}); referenced by "First song" (${firstSong.id}).`
        );
        expect(repeated.stdout).toContain(
            "Samples uploaded: 0, skipped: 2, deleted: 0, retained: 2"
        );
        expect(repeated.stdout).not.toContain("Deleted");

        const same = await samples.getOne(uploaded.id);
        const response = await fetch(
            fixture.client.files.getURL(same, same.audio)
        );

        expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
        expect(await readFile(audio, "utf8")).toBe(changedAudio);
    });

    it("stops before deleting samples if a saved song cannot be read", async () => {
        const sample = await createSample("test/drums/kick");
        const song = await fixture.client.collection("songs").create({
            definition: { schemaVersion: 1 },
            title: "Malformed song",
        });

        await expect(uploadSamples({})).rejects.toMatchObject({
            stderr: expect.stringContaining(
                `Cannot check sample references in song ${song.id}`
            ),
        });
        await expect(
            fixture.client.collection("samples").getOne(sample.id)
        ).resolves.toEqual(sample);
    });
});
