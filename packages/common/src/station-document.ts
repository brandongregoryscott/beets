import { isEmpty, isNumber, isString } from "lodash-es";
import type { StationPosition } from "./types/station-position.js";
import type { StationSnapshot } from "./types/station-snapshot.js";
import type { Station } from "./types/station.js";
import { ApiIdentifiers } from "./api-identifiers.js";
import { SampleDocument } from "./sample-document.js";
import { SongDocument } from "./song-document.js";

class StationDocument {
    static parse(input: unknown): StationSnapshot {
        if (
            !record(input) ||
            !record(input.station) ||
            !record(input.playlist) ||
            !Array.isArray(input.songs) ||
            !Array.isArray(input.samples)
        ) {
            throw new Error("Invalid station snapshot");
        }

        const { playlist, station } = input;

        if (
            !SongDocument.validId(station.id) ||
            !text(station.name) ||
            !(
                station.slug === "" || ApiIdentifiers.isStationId(station.slug)
            ) ||
            !positive(station.epochMs) ||
            !Number.isSafeInteger(station.epochMs) ||
            !SongDocument.validId(playlist.id) ||
            station.playlistId !== playlist.id ||
            !text(playlist.name) ||
            !Array.isArray(playlist.songIds) ||
            playlist.songIds.length !== input.songs.length ||
            !playlist.songIds.every((id) => SongDocument.validId(id))
        ) {
            throw new Error("Invalid station or playlist");
        }

        const songs = input.songs.map((song) => SongDocument.parse(song));

        if (
            songs.some(
                (song, index) =>
                    song.id !== (playlist.songIds as unknown[])[index]
            )
        ) {
            throw new Error("Station songs do not match playlist ordering");
        }

        const samples = input.samples.map((sample) =>
            SampleDocument.parse(sample)
        );
        const ids = new Set(samples.map((sample) => sample.id));

        if (
            ids.size !== samples.length ||
            songs.some((song) =>
                SongDocument.sampleIds(song.definition).some(
                    (id) => !ids.has(id)
                )
            )
        ) {
            throw new Error("Station references missing or duplicate samples");
        }

        return input as StationSnapshot;
    }

    static parsePosition(input: unknown): StationPosition {
        if (
            !record(input) ||
            !SongDocument.validId(input.stationId) ||
            !SongDocument.validId(input.playlistId) ||
            !positive(input.epochMs) ||
            !positive(input.serverNowMs)
        ) {
            throw new Error("Invalid station timing response");
        }

        const { position } = input;

        if (
            position !== null &&
            (!record(position) ||
                !SongDocument.validId(position.songId) ||
                !Number.isSafeInteger(position.playlistIndex) ||
                (position.playlistIndex as number) < 0 ||
                !positive(position.startsAtMs) ||
                !positive(position.endsAtMs) ||
                position.endsAtMs <= position.startsAtMs)
        ) {
            throw new Error("Invalid station song position");
        }

        return input as StationPosition;
    }

    static parseStation(input: unknown): Station {
        if (
            !record(input) ||
            !SongDocument.validId(input.id) ||
            !text(input.name) ||
            input.name.length > 200 ||
            !(input.slug === "" || ApiIdentifiers.isStationId(input.slug)) ||
            !SongDocument.validId(input.playlistId) ||
            !positive(input.epochMs) ||
            !Number.isSafeInteger(input.epochMs)
        ) {
            throw new Error(
                "Provide a station name, valid slug, playlist and epoch"
            );
        }

        return {
            epochMs: input.epochMs,
            id: input.id,
            name: input.name,
            playlistId: input.playlistId,
            slug: input.slug as string,
        };
    }
}

function record(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
    return isString(value) && !isEmpty(value.trim());
}

function positive(value: unknown): value is number {
    return isNumber(value) && Number.isFinite(value) && value > 0;
}

export { StationDocument };
