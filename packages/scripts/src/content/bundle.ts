import type { Playlist, SampleMetadata, Song, Station } from "@beets/common";
import {
    PlaylistDocument,
    SampleDocument,
    SongDocument,
    StationDocument,
} from "@beets/common";
import { isEmpty, isObjectLike, isString } from "lodash-es";
import { constants } from "node:fs";
import { access, readFile, realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";

type BundleSample = {
    audio: string;
    filename: string;
    id: string;
    metadata: SampleMetadata;
    name: string;
};

type ContentBundle = {
    playlists: Playlist[];
    samples: BundleSample[];
    schemaVersion: 1;
    songs: Song[];
    stations: Station[];
};

class Bundle {
    static async audioPath(
        directory: string,
        sample: BundleSample
    ): Promise<string> {
        const root = await realpath(directory);
        const path = resolve(root, sample.audio);

        if ((await realpath(path)) !== path) {
            throw new Error(`Audio must not use symlinks: ${sample.audio}`);
        }

        const info = await stat(path);

        if (!info.isFile() || info.size === 0 || info.size > 50 * 1024 * 1024) {
            throw new Error(
                `Audio must be a nonempty MP3 no larger than 50 MiB: ${sample.audio}`
            );
        }

        await access(path, constants.R_OK);

        return path;
    }

    static parse(input: unknown): ContentBundle {
        if (
            !record(input) ||
            input.schemaVersion !== 1 ||
            !Array.isArray(input.samples) ||
            !Array.isArray(input.songs) ||
            !Array.isArray(input.playlists) ||
            !Array.isArray(input.stations)
        ) {
            throw new Error(
                "Invalid content bundle or unsupported schema version"
            );
        }

        const samples = input.samples.map((value: unknown): BundleSample => {
            if (
                !record(value) ||
                !SongDocument.validId(value.id) ||
                !(isString(value.name) && !isObjectLike(value.name)) ||
                isEmpty(value.name.trim()) ||
                value.name.length > 500 ||
                value.audio !== `audio/${value.id}.mp3` ||
                !(isString(value.filename) && !isObjectLike(value.filename)) ||
                !/^[a-zA-Z0-9_.-]+\.mp3$/.test(value.filename)
            ) {
                throw new Error("Invalid bundle sample or audio path");
            }

            jsonLimit(
                value.metadata,
                1024 * 1024,
                `Sample ${value.id} metadata`
            );

            return {
                audio: value.audio as string,
                filename: value.filename,
                id: value.id,
                metadata: SampleDocument.parseMetadata(value.metadata),
                name: value.name,
            };
        });
        const songs = input.songs.map((value: unknown) => {
            const song = SongDocument.parse(value);

            return {
                definition: song.definition,
                id: song.id,
                title: song.title,
            };
        });
        const playlists = input.playlists.map((value: unknown) =>
            PlaylistDocument.parse(value)
        );
        const stations = input.stations.map((value: unknown) =>
            StationDocument.parseStation(value)
        );
        const sampleMap = unique(samples, "sample");
        const songMap = unique(songs, "song");
        const playlistMap = unique(playlists, "playlist");

        unique(stations, "station");

        if (
            new Set(samples.map((sample) => sample.name)).size !==
                samples.length ||
            new Set(
                stations
                    .filter((station) => !isEmpty(station.slug))
                    .map((station) => station.slug)
            ).size !==
                stations.filter((station) => !isEmpty(station.slug)).length
        ) {
            throw new Error("Duplicate sample names or station slugs");
        }

        for (const song of songs) {
            jsonLimit(
                song.definition,
                10 * 1024 * 1024,
                `Song ${song.id} definition`
            );

            const sampleIds = SongDocument.sampleIds(song.definition);

            if (sampleIds.length > 10000) {
                throw new Error(
                    `Song ${song.id} references more than 10000 samples`
                );
            }

            for (const id of sampleIds) {
                if (!sampleMap.has(id)) {
                    throw new Error(
                        `Song ${song.id} references missing sample ${id}`
                    );
                }
            }

            for (const layer of song.definition.layers) {
                for (const event of layer.events) {
                    const sample = sampleMap.get(event.sampleId);

                    if (sample === undefined) {
                        throw new Error(`Missing sample ${event.sampleId}`);
                    }

                    if (
                        event.offsetSeconds >= sample.metadata.duration ||
                        (event.durationSeconds !== undefined &&
                            event.offsetSeconds + event.durationSeconds >
                                sample.metadata.duration + 0.001)
                    ) {
                        throw new Error(
                            `Song ${song.id} event ${event.id} exceeds its sample duration`
                        );
                    }
                }
            }
        }

        for (const playlist of playlists) {
            if (playlist.songIds.some((id) => !songMap.has(id))) {
                throw new Error(
                    `Playlist ${playlist.id} references a missing song`
                );
            }
        }

        for (const station of stations) {
            if (!playlistMap.has(station.playlistId)) {
                throw new Error(
                    `Station ${station.id} references a missing playlist`
                );
            }

            if (station.epochMs > Date.now()) {
                throw new Error(`Station ${station.id} has a future epoch`);
            }
        }

        return { playlists, samples, schemaVersion: 1, songs, stations };
    }

    static async read(directory: string): Promise<ContentBundle> {
        const bundle = Bundle.parse(
            JSON.parse(
                await readFile(resolve(directory, "manifest.json"), "utf8")
            )
        );

        for (const sample of bundle.samples) {
            await Bundle.audioPath(directory, sample);
        }

        return bundle;
    }
}

function record(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function unique<T extends { id: string }>(
    values: T[],
    label: string
): Map<string, T> {
    const map = new Map(values.map((value) => [value.id, value]));

    if (map.size !== values.length) {
        throw new Error(`Duplicate ${label} IDs`);
    }

    return map;
}

function jsonLimit(input: unknown, limit: number, label: string): void {
    if (Buffer.byteLength(JSON.stringify(input)) > limit) {
        throw new Error(`${label} exceeds its PocketBase JSON field limit`);
    }
}

export { Bundle };
export type { ContentBundle };
