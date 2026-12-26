import { Command, Flags } from "@oclif/core";
import { isEmpty } from "lodash-es";
import { resolve } from "node:path";
import { contentUrl } from "./cli/content-url.ts";
import { Pocketbase } from "./content/pocketbase.ts";
import { Transfer } from "./content/transfer.ts";

class ExportContent extends Command {
    static override description =
        "Export selected Stations and their Playlists, Songs, and Samples from PocketBase.";

    static override flags = {
        all: Flags.boolean({
            description: "Export every Station",
            exclusive: ["stations"],
        }),
        out: Flags.string({
            description: "New directory for the exported bundle",
            required: true,
        }),
        stations: Flags.string({
            description: "Comma-separated Station slugs or IDs",
        }),
        url: contentUrl,
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(ExportContent);

        if (
            isEmpty(flags.out) ||
            (!flags.all && flags.stations === undefined)
        ) {
            this.error("Provide --out and either --stations or --all");
        }

        const selectors = flags.stations?.split(",");

        if (selectors?.some((value) => isEmpty(value.trim())) === true) {
            this.error("Station selectors must not be empty");
        }

        const client = await Pocketbase.connect(flags.url);
        const directory = resolve(flags.out);

        client.autoCancellation(false);

        const result = await Transfer.exportContent(
            client,
            directory,
            selectors
        );

        this.log(
            `Exported ${result.stations.length} stations, ${result.playlists.length} playlists, ${result.songs.length} songs, ${result.samples.length} samples to ${directory}`
        );
    }
}

export { ExportContent };
