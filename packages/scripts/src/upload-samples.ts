import type { Song } from "@beets/common";
import type PocketBase from "pocketbase";
import { SampleDocument, SongDocument } from "@beets/common";
import { Command, Flags } from "@oclif/core";
import { isEmpty, isObjectLike, isString } from "lodash-es";
import { readFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Pocketbase } from "./content/pocketbase.ts";

type UploadedSample = { id: string; name: string };

const PREP_OUTPUT_ROOT = resolve(import.meta.dirname, "../tmp/samples");

class UploadSamples extends Command {
    static override description =
        "Upload missing Samples and remove Samples absent from the prepared library if no saved Song uses them.";

    static override flags = {
        "audio-dir": Flags.string({
            default: PREP_OUTPUT_ROOT,
            description: "Prepared audio directory",
        }),
        library: Flags.string({
            default: join(PREP_OUTPUT_ROOT, "library.json"),
            description: "Prepared library manifest",
        }),
        verbose: Flags.boolean({
            description: "Show per-Sample results and Song references",
        }),
    };

    async run(): Promise<void> {
        const { flags } = await this.parse(UploadSamples);

        const library: unknown = JSON.parse(
            await readFile(resolve(flags.library), "utf8")
        );

        if (
            library == null ||
            typeof library !== "object" ||
            Array.isArray(library)
        ) {
            throw new Error("Invalid prepared sample library");
        }

        const client = await Pocketbase.connect();
        const samples = client.collection("samples");
        const uploaded = await samples.getFullList<UploadedSample>({
            fields: "id,name",
        });
        const existing = new Set(uploaded.map((sample) => sample.name));
        const prepared = new Map(Object.entries(library));
        const audioRoot = resolve(flags["audio-dir"]);
        const verbose = flags.verbose === true;
        let uploadedCount = 0;

        for (const [name, input] of prepared) {
            if (existing.has(name)) {
                if (verbose) {
                    process.stdout.write(
                        `Skipped ${name}; already uploaded. Use a new name for a new sample.\n`
                    );
                }

                continue;
            }

            if (
                input == null ||
                typeof input !== "object" ||
                !("file" in input) ||
                !(isString(input.file) && !isObjectLike(input.file))
            ) {
                throw new Error(`Missing audio path for ${name}`);
            }

            const metadata = SampleDocument.parseMetadata(input);
            // Keep storage paths and source IDs out of persisted musical metadata.
            const clean = { ...metadata } as Record<string, unknown>;

            delete clean.file;
            delete clean.id;

            const file = resolve(audioRoot, input.file);
            const local = relative(audioRoot, file);

            if (
                isAbsolute(local) ||
                local === ".." ||
                local.startsWith(`..${sep}`) ||
                !file.endsWith(".mp3")
            ) {
                throw new Error(`Invalid prepared audio path for ${name}`);
            }

            const bytes = await readFile(file);
            const record = await samples.create({
                audio: new File([bytes], basename(file), {
                    type: "audio/mpeg",
                }),
                metadata: clean,
                name,
            });

            uploadedCount++;

            if (verbose) {
                process.stdout.write(`${record.id} ${name}\n`);
            }
        }

        const absent = uploaded.filter((sample) => !prepared.has(sample.name));
        const retained = isEmpty(absent)
            ? 0
            : await reconcileAbsentSamples(client, absent, verbose);

        process.stdout.write(
            `Samples uploaded: ${uploadedCount}, skipped: ${prepared.size - uploadedCount}, deleted: ${absent.length - retained}, retained: ${retained}\n`
        );
    }
}

async function reconcileAbsentSamples(
    client: PocketBase,
    absent: UploadedSample[],
    verbose: boolean
): Promise<number> {
    const songs = await client.collection("songs").getFullList({
        fields: "id,title,definition",
        sort: "title,id",
    });
    const references = new Map<string, string[]>();

    for (const record of songs) {
        let song: Song;

        try {
            song = SongDocument.parse(record);
        } catch (cause) {
            throw new Error(
                `Cannot check sample references in song ${record.id}: ${cause instanceof Error ? cause.message : String(cause)}`,
                { cause }
            );
        }

        const label = `${JSON.stringify(song.title)} (${song.id})`;

        for (const sampleId of SongDocument.sampleIds(song.definition)) {
            const matches = references.get(sampleId);

            if (matches === undefined) {
                references.set(sampleId, [label]);
            } else {
                matches.push(label);
            }
        }
    }

    const samples = client.collection("samples");
    let retained = 0;

    for (const { id, name } of absent) {
        const matches = references.get(id);

        if (matches !== undefined) {
            retained++;

            if (verbose) {
                process.stdout.write(
                    `Retained ${name} (${id}); referenced by ${matches.join(", ")}.\n`
                );
            }

            continue;
        }

        await samples.delete(id);

        if (verbose) {
            process.stdout.write(
                `Deleted ${name} (${id}); absent from the prepared library.\n`
            );
        }
    }

    return retained;
}

export { UploadSamples };
