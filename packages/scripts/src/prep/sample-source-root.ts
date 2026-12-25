import { isEmpty } from "lodash-es";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

function sampleSourceRoot(
    scriptsRoot: string,
    configured = process.env.SAMPLES_SOURCE_DIR
): string {
    const directory = configured?.trim();

    if (directory == null || isEmpty(directory)) {
        return join(scriptsRoot, "samples-src");
    }

    if (directory === "~") {
        return homedir();
    }

    if (directory.startsWith("~/")) {
        return resolve(homedir(), directory.slice(2));
    }

    return resolve(scriptsRoot, directory);
}

async function requireSampleSourceRoot(directory: string): Promise<void> {
    const entry = await stat(directory).catch(
        (error: NodeJS.ErrnoException) => {
            if (error.code === "ENOENT") {
                throw new Error(
                    `Sample source directory does not exist: ${directory}. Set SAMPLES_SOURCE_DIR in packages/scripts/.env.local to your source library.`
                );
            }

            throw error;
        }
    );

    if (!entry.isDirectory()) {
        throw new Error(`Sample source path is not a directory: ${directory}`);
    }
}

export { requireSampleSourceRoot, sampleSourceRoot };
