import { isEmpty } from "lodash-es";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

type Manifest = {
    [key: string]: unknown;
    devDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
    workspaces?: string[];
};

type LockEntry = { link?: boolean; resolved?: string } & Manifest;

type Lockfile = { [key: string]: unknown; packages: Record<string, LockEntry> };

const [, , destination] = process.argv;

/**
 * npm's workspace filter alone would also install other workspaces' production
 * dependencies.
 */
class RuntimePackage {
    static async prepare(destination: string): Promise<void> {
        const workspaces = ["apps/api", "packages/common"];
        const root = await readManifest("package.json");
        const lockDocument = await readManifest("package-lock.json");

        if (
            !isObject(lockDocument.packages) ||
            !Object.values(lockDocument.packages).every(isObject)
        ) {
            throw new Error("Invalid packages map in package-lock.json");
        }

        const lock = lockDocument as Lockfile;

        if (
            lock.packages[""] == null ||
            workspaces.some((workspace) => lock.packages[workspace] == null)
        ) {
            throw new Error(
                "Runtime workspaces are missing from package-lock.json"
            );
        }

        const clean = (manifest: Manifest): Manifest => {
            const {
                devDependencies: _dev,
                scripts: _scripts,
                ...runtime
            } = manifest;

            return runtime;
        };

        const write = async (path: string, value: unknown) => {
            const output = resolve(destination, path);

            await mkdir(dirname(output), { recursive: true });
            await writeFile(output, JSON.stringify(value, null, 4) + "\n");
        };

        const manifest = { ...clean(root), workspaces };

        lock.packages[""] = { ...clean(lock.packages[""]), workspaces };

        for (const [path, entry] of Object.entries(lock.packages)) {
            if (
                (!isEmpty(path) &&
                    !path.startsWith("node_modules/") &&
                    !workspaces.includes(path)) ||
                (entry.link === true &&
                    entry.resolved != null &&
                    !workspaces.includes(entry.resolved))
            ) {
                delete lock.packages[path];
            }
        }

        for (const workspace of workspaces) {
            const original = await readManifest(`${workspace}/package.json`);

            lock.packages[workspace] = clean(lock.packages[workspace]);
            await write(`${workspace}/package.json`, clean(original));
        }

        await write("package.json", manifest);
        await write("package-lock.json", lock);
    }
}

function isObject(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

async function readManifest(path: string): Promise<Manifest> {
    const contents = await readFile(path, "utf8");
    let value: unknown;

    try {
        value = JSON.parse(contents);
    } catch (cause) {
        throw new Error(`Invalid JSON in ${path}`, { cause });
    }

    if (!isObject(value)) {
        throw new Error(`Expected a package document object in ${path}`);
    }

    return value;
}

if (destination == null) {
    throw new Error("Provide an empty destination directory");
}

await RuntimePackage.prepare(destination);
