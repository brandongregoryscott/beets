import { ApiIdentifiers, SongDocument } from "@beets/common";
import { Command, Flags } from "@oclif/core";
import { isEmpty } from "lodash-es";
import { ClientResponseError } from "pocketbase";
import { Pocketbase } from "./content/pocketbase.ts";

class ConfigureStation extends Command {
    static override description =
        "Configure a Station playlist and reset its epoch by default. Restart the API to activate the changes.";

    static override flags = {
        "epoch-ms": Flags.integer({
            description: "Station epoch in milliseconds (defaults to now)",
            max: Number.MAX_SAFE_INTEGER,
            min: 1,
        }),
        name: Flags.string({ description: "Station name", required: true }),
        slug: Flags.string({ description: "Station slug", required: true }),
        songs: Flags.string({
            description:
                "Comma-separated Song IDs (pass an empty string for an empty playlist)",
            required: true,
        }),
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(ConfigureStation);

        const epochMs = flags["epoch-ms"] ?? Date.now();
        const ids = isEmpty(flags.songs) ? [] : flags.songs.split(",");

        if (
            !ApiIdentifiers.isStationId(flags.slug) ||
            isEmpty(flags.name.trim()) ||
            flags.name.length > 200 ||
            !ids.every((id) => SongDocument.validId(id)) ||
            epochMs > Date.now()
        ) {
            throw new Error(
                "Provide a valid --slug, --name, --songs and a positive --epoch-ms no later than now"
            );
        }

        const client = await Pocketbase.connect();

        for (const id of new Set(ids)) {
            const record = await client.collection("songs").getOne(id);

            SongDocument.parse({
                definition: record.definition,
                id: record.id,
                title: record.title,
            });
        }

        let existing;

        try {
            existing = await client
                .collection("stations")
                .getFirstListItem(
                    client.filter("slug = {:slug}", { slug: flags.slug })
                );
        } catch (error) {
            if (
                !(error instanceof ClientResponseError) ||
                error.status !== 404
            ) {
                throw error;
            }
        }

        const playlists = client.collection("playlists");
        const body = { name: flags.name, songIds: ids };
        const playlist =
            existing == null
                ? await playlists.create(body)
                : await playlists.update(existing.playlist, body);
        const stationBody = {
            epochMs,
            name: flags.name,
            playlist: playlist.id,
            slug: flags.slug,
        };
        const station =
            existing == null
                ? await client.collection("stations").create(stationBody)
                : await client
                      .collection("stations")
                      .update(existing.id, stationBody);

        process.stdout.write(
            `${station.id} /station/${flags.slug}\nRestart the API to activate this playlist.\n`
        );
    }
}

export { ConfigureStation };
