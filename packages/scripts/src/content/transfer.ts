import type { RecordModel } from "pocketbase";
import type PocketBase from "pocketbase";
import { SongDocument } from "@beets/common";
import { isEmpty, isObjectLike, isString } from "lodash-es";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { ContentBundle } from "./bundle.ts";
import { Bundle } from "./bundle.ts";

type ContentRecords = Record<Collection, RecordModel[]>;

type Collection = (typeof collections)[number];

type Change = {
    action: "create" | "skip" | "update";
    body: Record<string, unknown>;
    collection: Collection;
    id: string;
};

const collections = ["samples", "songs", "playlists", "stations"] as const;

class Transfer {
    static async applyImport(
        client: PocketBase,
        directory: string,
        bundle: ContentBundle,
        changes: Change[],
        report: (message: string) => void
    ): Promise<void> {
        for (const change of changes) {
            if (change.action === "skip") {
                continue;
            }

            try {
                const body = { ...change.body };

                if (change.collection === "samples") {
                    const sample = required(
                        bundle.samples.find((sample) => sample.id === change.id)
                    );

                    body.audio = new File(
                        [
                            await readFile(
                                await Bundle.audioPath(directory, sample)
                            ),
                        ],
                        sample.filename,
                        { type: "audio/mpeg" }
                    );
                }

                const service = client.collection(change.collection);

                if (change.action === "create") {
                    await service.create({ ...body, id: change.id });
                } else {
                    await service.update(change.id, body);
                }
            } catch (error) {
                throw new Error(
                    `${change.action} ${change.collection}/${change.id} failed: ${error instanceof Error ? error.message : "unknown error"}. Completed writes remain; preview and re-run to resume.`,
                    { cause: error }
                );
            }

            report(`${change.action} ${change.collection}/${change.id}`);
        }
    }

    static async exportContent(
        client: PocketBase,
        directory: string,
        selectors?: string[]
    ): Promise<ContentBundle> {
        const source = await Transfer.records(client);
        const bundle = selectBundle(source, selectors);

        // Refuse existing output directories. A failed export has no manifest and can never be imported.
        await mkdir(dirname(directory), { recursive: true });
        await mkdir(directory);
        await mkdir(resolve(directory, "audio"));

        const byId = new Map(
            source.samples.map((sample) => [sample.id, sample])
        );

        for (const sample of bundle.samples) {
            const url = client.files.getURL(
                required(byId.get(sample.id)),
                sample.filename
            );
            const response = await fetch(url, {
                signal: AbortSignal.timeout(60_000),
            });

            if (!response.ok) {
                throw new Error(
                    `Could not download sample ${sample.id}: HTTP ${response.status}`
                );
            }

            await writeFile(
                resolve(directory, sample.audio),
                new Uint8Array(await response.arrayBuffer())
            );
            await Bundle.audioPath(directory, sample);
        }

        await writeFile(
            resolve(directory, "manifest.json"),
            JSON.stringify(bundle, null, 2) + "\n"
        );

        return bundle;
    }

    static planImport(bundle: ContentBundle, target: ContentRecords): Change[] {
        const bodies: Record<Collection, Record<string, unknown>[]> = {
            playlists: bundle.playlists.map(({ id, name, songIds }) => ({
                id,
                name,
                songIds,
            })),
            samples: bundle.samples.map(({ id, metadata, name }) => ({
                id,
                metadata,
                name,
            })),
            songs: bundle.songs.map(({ definition, id, title }) => ({
                definition,
                id,
                samples: SongDocument.sampleIds(definition),
                title,
            })),
            stations: bundle.stations.map(
                ({ epochMs, id, name, playlistId, slug }) => ({
                    epochMs,
                    id,
                    name,
                    playlist: playlistId,
                    slug,
                })
            ),
        };
        const changes: Change[] = [];

        for (const collection of collections) {
            const existing = new Map(
                target[collection].map((record) => [record.id, record])
            );

            for (const item of bodies[collection]) {
                const { id: recordId, ...body } = item;
                const id = String(recordId);
                const current = existing.get(id);

                if (collection === "samples") {
                    const collision = target.samples.find(
                        (record) =>
                            record.name === body.name && record.id !== id
                    );

                    if (collision !== undefined) {
                        throw new Error(
                            `Sample name ${String(body.name)} belongs to a different destination ID (${collision.id})`
                        );
                    }

                    if (
                        current !== undefined &&
                        (current.name !== body.name ||
                            !isDeepStrictEqual(
                                current.metadata,
                                body.metadata
                            ) ||
                            !(
                                isString(current.audio) &&
                                !isObjectLike(current.audio)
                            ) ||
                            isEmpty(current.audio))
                    ) {
                        throw new Error(
                            `Sample ${id} conflicts with immutable destination content; use a new sample name and ID`
                        );
                    }
                }

                if (collection === "stations") {
                    const collision = target.stations.find(
                        (record) =>
                            body.slug !== "" &&
                            record.slug === body.slug &&
                            record.id !== id
                    );

                    if (collision !== undefined) {
                        throw new Error(
                            `Station slug ${String(body.slug)} belongs to a different destination ID (${collision.id})`
                        );
                    }
                }

                const same =
                    current !== undefined &&
                    Object.entries(body).every(([key, value]) =>
                        isDeepStrictEqual(current[key], value)
                    );

                const existingAction = same ? "skip" : "update";

                changes.push({
                    action: current === undefined ? "create" : existingAction,
                    body,
                    collection,
                    id,
                });
            }
        }

        return changes;
    }

    static async records(client: PocketBase): Promise<ContentRecords> {
        // Only these four collections participate; statistics and account data are never read.
        const [samples, songs, playlists, stations] = await Promise.all(
            collections.map((name) =>
                client.collection(name).getFullList({ sort: "id" })
            )
        );

        return { playlists, samples, songs, stations };
    }
}

function required<T>(value: T | undefined): T {
    if (value === undefined) {
        throw new Error("Missing content dependency");
    }

    return value;
}

function stationBody(record: RecordModel) {
    return {
        epochMs: record.epochMs,
        id: record.id,
        name: record.name,
        playlistId: record.playlist,
        slug: record.slug ?? "",
    };
}

function selectBundle(
    source: ContentRecords,
    selectors?: string[]
): ContentBundle {
    const selected =
        selectors === undefined
            ? source.stations
            : selectors.map((selector) => {
                  const matches = source.stations.filter(
                      (station) =>
                          station.id === selector || station.slug === selector
                  );

                  if (matches.length !== 1) {
                      throw new Error(
                          `Station selector must match exactly one station: ${selector}`
                      );
                  }

                  return matches[0];
              });
    const stations = [
        ...new Map(selected.map((station) => [station.id, station])).values(),
    ];
    const playlistIds = new Set(
        stations.map((station) => station.playlist as string)
    );
    const playlists =
        selectors === undefined
            ? source.playlists
            : source.playlists.filter((playlist) =>
                  playlistIds.has(playlist.id)
              );
    const songIds = new Set(
        playlists.flatMap((playlist) => playlist.songIds as string[])
    );
    const songs = (
        selectors === undefined
            ? source.songs
            : source.songs.filter((song) => songIds.has(song.id))
    ).map((song) =>
        SongDocument.parse({
            definition: song.definition,
            id: song.id,
            title: song.title,
        })
    );
    const sampleIds = new Set(
        songs.flatMap((song) => SongDocument.sampleIds(song.definition))
    );
    const samples =
        selectors === undefined
            ? source.samples
            : source.samples.filter((sample) => sampleIds.has(sample.id));

    return Bundle.parse({
        playlists: playlists.map((playlist) => ({
            id: playlist.id,
            name: playlist.name,
            songIds: playlist.songIds,
        })),
        samples: samples.map((sample) => ({
            audio: `audio/${sample.id}.mp3`,
            filename: sample.audio,
            id: sample.id,
            metadata: sample.metadata,
            name: sample.name,
        })),
        schemaVersion: 1,
        songs,
        stations: stations.map(stationBody),
    });
}

export { Transfer };
