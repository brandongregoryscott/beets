import { Command, Flags } from "@oclif/core";
import { isEmpty } from "lodash-es";
import { resolve } from "node:path";
import { contentUrl } from "./cli/content-url.ts";
import { Bundle } from "./content/bundle.ts";
import { Pocketbase } from "./content/pocketbase.ts";
import { Transfer } from "./content/transfer.ts";

class ImportContent extends Command {
    static override description =
        "Preview or import a PocketBase content bundle. Imports preserve record IDs and Station epochs.";

    static override flags = {
        apply: Flags.boolean({
            description: "Write the planned changes to the destination",
        }),
        from: Flags.string({
            description: "Directory containing the exported bundle",
            required: true,
        }),
        url: contentUrl,
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(ImportContent);

        if (isEmpty(flags.from)) {
            this.error("Provide a bundle directory with --from");
        }

        const directory = resolve(flags.from);
        // Validate the entire bundle and all audio before contacting the destination.
        const bundle = await Bundle.read(directory);
        const client = await Pocketbase.connect(flags.url);

        client.autoCancellation(false);

        const changes = Transfer.planImport(
            bundle,
            await Transfer.records(client)
        );

        this.log(`Destination: ${flags.url}`);

        for (const change of changes) {
            this.log(
                `${change.action} ${change.collection}/${change.id} ${JSON.stringify(change.body.name ?? change.body.title)}`
            );
        }

        if (!flags.apply) {
            this.log("Preview only. Run with --apply to write these changes.");

            return;
        }

        await Transfer.applyImport(
            client,
            directory,
            bundle,
            changes,
            (message) => this.log(`${message} complete`)
        );
        this.log(
            "Content imported. Restart the destination API and reload listeners to activate changes."
        );
    }
}

export { ImportContent };
