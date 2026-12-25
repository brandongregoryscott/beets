import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, afterEach, expect, it } from "vitest";

const run = promisify(execFile);

const script = resolve(import.meta.dirname, "../prepare-runtime.ts");

const roots: string[] = [];

async function fixture() {
    const root = await mkdtemp(join(tmpdir(), "runtime-package-"));

    roots.push(root);

    const manifest = {
        dependencies: { exact: "1.2.3" },
        devDependencies: { tool: "4.5.6" },
        name: "runtime",
        scripts: { prepare: "do not run" },
    };
    const packages = {
        "": manifest,
        "apps/api": manifest,
        "apps/web": manifest,
        "node_modules/@beets/api": { link: true, resolved: "apps/api" },
        "node_modules/@beets/scripts": {
            link: true,
            resolved: "packages/scripts",
        },
        "node_modules/@beets/web": { link: true, resolved: "apps/web" },
        "node_modules/exact": { integrity: "retained", version: "1.2.3" },
        "packages/common": manifest,
        "packages/scripts": manifest,
    };

    for (const path of [
        "package.json",
        "apps/api/package.json",
        "packages/common/package.json",
    ]) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), JSON.stringify(manifest));
    }

    await writeFile(
        join(root, "package-lock.json"),
        JSON.stringify({ lockfileVersion: 3, packages })
    );

    return root;
}

describe("RuntimePackage.prepare", () => {
    afterEach(async () => {
        for (const root of roots.splice(0)) {
            await rm(root, { force: true, recursive: true });
        }
    });

    it("isolates runtime workspaces while retaining exact locked dependencies", async () => {
        const root = await fixture();
        const destination = join(root, "output");

        await run(process.execPath, [script, destination], { cwd: root });

        const manifest = JSON.parse(
            await readFile(join(destination, "package.json"), "utf8")
        );
        const lock = JSON.parse(
            await readFile(join(destination, "package-lock.json"), "utf8")
        );

        expect(manifest).toEqual({
            dependencies: { exact: "1.2.3" },
            name: "runtime",
            workspaces: ["apps/api", "packages/common"],
        });
        expect(lock.packages["apps/web"]).toBeUndefined();
        expect(lock.packages["packages/scripts"]).toBeUndefined();
        expect(lock.packages["node_modules/@beets/scripts"]).toBeUndefined();
        expect(lock.packages["node_modules/@beets/web"]).toBeUndefined();
        expect(lock.packages["node_modules/@beets/api"]).toEqual({
            link: true,
            resolved: "apps/api",
        });
        expect(lock.packages["node_modules/exact"]).toEqual({
            integrity: "retained",
            version: "1.2.3",
        });

        const workspace = JSON.parse(
            await readFile(join(destination, "apps/api/package.json"), "utf8")
        );

        expect(workspace.devDependencies).toBeUndefined();
        expect(workspace.scripts).toBeUndefined();
    });

    it.each(["{broken", "null", '{"packages":[]}', '{"packages":{}}'])(
        "rejects invalid lock input %s before producing runtime files",
        async (contents) => {
            const root = await fixture();

            await writeFile(join(root, "package-lock.json"), contents);

            const destination = join(root, "output");

            await expect(
                run(process.execPath, [script, destination], { cwd: root })
            ).rejects.toThrow(/package-lock.json/);
            await expect(
                readFile(join(destination, "package.json"))
            ).rejects.toMatchObject({ code: "ENOENT" });
        }
    );
});
