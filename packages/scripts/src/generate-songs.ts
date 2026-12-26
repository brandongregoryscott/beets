import type { Sample } from "@beets/common";
import { ApiRoutes, SampleDocument } from "@beets/common";
import { Command, Flags } from "@oclif/core";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
    generateSong,
    generationLibrary,
} from "./composition/generate-song.ts";
import { SeedGenerator } from "./composition/seed-generator.ts";
import { StationRecipe } from "./composition/station-recipe.ts";
import { readJsonFile } from "./utilities/read-json-file.ts";

class GenerateSongs extends Command {
    static override description =
        "Generate editable Song JSON from uploaded Samples and a Station recipe.";

    static override flags = {
        api: Flags.string({
            default: () =>
                Promise.resolve(process.env.API_URL ?? "http://127.0.0.1:5657"),
            description: "API origin",
        }),
        count: Flags.integer({
            default: 1,
            description: "Number of Songs to generate",
            max: 1000,
            min: 1,
        }),
        offset: Flags.integer({
            default: 0,
            description: "Number of generation seeds to skip",
            max: Number.MAX_SAFE_INTEGER,
            min: 0,
        }),
        "out-dir": Flags.string({
            default: resolve(import.meta.dirname, "../tmp/songs"),
            description: "Directory for generated Song JSON",
        }),
        station: Flags.string({
            description: "Station recipe ID",
            required: true,
        }),
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(GenerateSongs);

        if (!/^[a-z0-9-]{1,40}$/.test(flags.station)) {
            this.error(
                "--station must be a recipe ID of 1–40 lowercase letters, digits or hyphens"
            );
        }

        const response = await fetch(
            `${flags.api.replace(/\/$/, "")}${ApiRoutes.Samples}`
        );

        if (!response.ok) {
            throw new Error(
                `Cannot load uploaded samples (${response.status})`
            );
        }

        const input: unknown = await response.json();

        if (!Array.isArray(input)) {
            throw new Error("Invalid samples response");
        }

        const samples: Sample[] = input.map((sample) =>
            SampleDocument.parse(sample)
        );
        const station = await readJsonFile(
            resolve(
                import.meta.dirname,
                `../config/stations/${flags.station}.json`
            ),
            StationRecipe.parse
        );

        if (station.id !== flags.station) {
            throw new Error(
                "Station recipe identity does not match its filename"
            );
        }

        const directory = resolve(flags["out-dir"]);

        await mkdir(directory, { recursive: true });

        for (const seed of SeedGenerator.propose({
            count: flags.count,
            library: generationLibrary(samples),
            offset: flags.offset,
            station,
        })) {
            const song = generateSong({ samples, seed, station });
            const file = join(directory, `${song.id}.json`);

            await writeFile(file, `${JSON.stringify(song, null, 2)}\n`, {
                flag: "wx",
            });
            this.log(file);
        }
    }
}

export { GenerateSongs };
