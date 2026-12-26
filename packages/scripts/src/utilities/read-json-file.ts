import { readFile } from "node:fs/promises";

/** Keep filesystem failures intact and identify invalid source documents. */
async function readJsonFile<T>(
    path: string,
    parse: (input: unknown) => T
): Promise<T> {
    const contents = await readFile(path, "utf8");
    let input: unknown;

    try {
        input = JSON.parse(contents);
    } catch (cause) {
        throw new Error(`Invalid JSON in ${path}`, { cause });
    }

    try {
        return parse(input);
    } catch (cause) {
        throw new Error(`Invalid ${path}: ${(cause as Error).message}`, {
            cause,
        });
    }
}

export { readJsonFile };
