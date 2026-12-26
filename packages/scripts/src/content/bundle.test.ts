import {
    PlaylistFactory,
    SongAmbienceFactory,
    SongEventFactory,
    SongFactory,
    SongLayerFactory,
    StationFactory,
} from "@beets/common/testing";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, afterEach, expect, it } from "vitest";
import { ContentBundleFactory } from "../test/factories/index.ts";
import { Bundle } from "./bundle.ts";

describe("Bundle", () => {
    describe(".parse", () => {
        it.each([
            "../outside.mp3",
            "/tmp/outside.mp3",
            "audio/other.mp3",
            "audio/../../outside.mp3",
        ])("rejects unsafe or mismatched audio path %s", (path) => {
            const bundle = ContentBundleFactory.build();

            bundle.samples[0].audio = path;
            expect(() => Bundle.parse(bundle)).toThrow(/audio path/);
        });

        it("rejects missing ambience, song and playlist references and invalid source regions", () => {
            const missingAudio = ContentBundleFactory.build({
                songs: [
                    SongFactory.build({
                        definition: {
                            ambience: [
                                SongAmbienceFactory.build({
                                    fadeSeconds: 0,
                                    gain: 0.5,
                                    sampleId: "missing00000001",
                                }),
                            ],
                        },
                    }),
                ],
            });
            const invalidSource = ContentBundleFactory.build({
                songs: [
                    SongFactory.build({
                        definition: {
                            layers: [
                                SongLayerFactory.build({
                                    events: [
                                        SongEventFactory.build({
                                            durationSeconds: 0.4,
                                            offsetSeconds: 0.2,
                                        }),
                                    ],
                                }),
                            ],
                        },
                    }),
                ],
            });
            const missingSong = ContentBundleFactory.build({
                playlists: [
                    PlaylistFactory.build({ songIds: ["missing00000001"] }),
                ],
            });
            const missingPlaylist = ContentBundleFactory.build({
                stations: [
                    StationFactory.build({ playlistId: "missing00000001" }),
                ],
            });

            expect(() => Bundle.parse(missingAudio)).toThrow(/missing sample/);
            expect(() => Bundle.parse(invalidSource)).toThrow(/duration/);
            expect(() => Bundle.parse(missingSong)).toThrow(/missing song/);
            expect(() => Bundle.parse(missingPlaylist)).toThrow(
                /missing playlist/
            );
        });

        it("rejects duplicate IDs and unique names while allowing repeated playlist entries and empty stations", () => {
            const bundle = ContentBundleFactory.build();

            bundle.samples.push(bundle.samples[0]);
            expect(() => Bundle.parse(bundle)).toThrow(/Duplicate sample IDs/);
            bundle.samples[1] = {
                ...bundle.samples[0],
                audio: "audio/sample000000002.mp3",
                id: "sample000000002",
            };
            expect(() => Bundle.parse(bundle)).toThrow(
                /Duplicate sample names/
            );
            bundle.samples.pop();
            expect(Bundle.parse(bundle).playlists[0].songIds).toHaveLength(2);
            bundle.playlists[0].songIds = [];
            expect(Bundle.parse(bundle).playlists[0].songIds).toEqual([]);
        });

        it("rejects metadata exceeding the storage limit before planning an import", () => {
            const bundle = ContentBundleFactory.build();

            bundle.samples[0].metadata.tags = ["x".repeat(1024 * 1024)];
            expect(() => Bundle.parse(bundle)).toThrow(/JSON field limit/);
        });
    });

    describe(".read", () => {
        const roots: string[] = [];

        afterEach(async () => {
            for (const root of roots.splice(0)) {
                await rm(root, { force: true, recursive: true });
            }
        });

        it("rejects symlinked and empty bundle audio files", async () => {
            const root = await mkdtemp(resolve(tmpdir(), "content-bundle-"));

            roots.push(root);

            const bundle = ContentBundleFactory.build();

            await mkdir(resolve(root, "audio"));
            await writeFile(
                resolve(root, "manifest.json"),
                JSON.stringify(bundle)
            );
            await writeFile(resolve(root, "outside.mp3"), "audio");

            const file = resolve(root, bundle.samples[0].audio);

            await symlink(resolve(root, "outside.mp3"), file);
            await expect(Bundle.read(root)).rejects.toThrow(/symlinks/);
            await rm(file);
            await writeFile(file, "");
            await expect(Bundle.read(root)).rejects.toThrow(/nonempty/);
        });

        it("accepts the committed demo content", async () => {
            const demo = await Bundle.read(
                resolve(import.meta.dirname, "../../demo")
            );

            expect(demo.stations.map(({ slug }) => slug)).toEqual(["boombap"]);
        });
    });
});
