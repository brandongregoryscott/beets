import { Command, Flags } from "@oclif/core";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { SamplePrep } from "./prep/sample-prep.ts";
import { sampleSourceRoot } from "./prep/sample-source-root.ts";

class PrepSamples extends Command {
    static override description =
        "Analyze and render source audio into the prepared sample library.";

    static override flags = {
        force: Flags.boolean({ description: "Rebuild every sample" }),
        jobs: Flags.integer({
            default: Math.min(4, availableParallelism()),
            description: "Maximum parallel renders",
            min: 1,
        }),
        verbose: Flags.boolean({
            description:
                "Show tool versions, per-source results, and review details",
        }),
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(PrepSamples);

        const root = resolve(import.meta.dirname, "..");

        await SamplePrep.prepareSamples({
            ...flags,
            outputRoot: join(root, "tmp/samples"),
            sourceRoot: sampleSourceRoot(root),
        });
    }
}

export { PrepSamples };
