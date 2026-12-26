import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";

type Workspace = {
    name: string;
    tasks: { items: { name: string; command: string | null }[] };
};

type TurboData = {
    packages: { items: Workspace[] };
    affectedPackages?: { items: { name: string }[] };
};

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasName(value: unknown): value is { name: string } {
    return isObject(value) && typeof value.name === "string";
}

function hasItems<T>(
    value: unknown,
    accepts: (item: unknown) => item is T
): value is { items: T[] } {
    return (
        isObject(value) &&
        Array.isArray(value.items) &&
        value.items.every(accepts)
    );
}

function isTask(value: unknown): value is Workspace["tasks"]["items"][number] {
    return (
        hasName(value) &&
        "command" in value &&
        (typeof value.command === "string" || value.command === null)
    );
}

function isWorkspace(value: unknown): value is Workspace {
    return hasName(value) && "tasks" in value && hasItems(value.tasks, isTask);
}

function isTurboData(value: unknown): value is TurboData {
    return (
        isObject(value) &&
        hasItems(value.packages, isWorkspace) &&
        (!Object.hasOwn(value, "affectedPackages") ||
            hasItems(value.affectedPackages, hasName))
    );
}

export function parseTurboResponse(
    stdout: string,
    requireAffected: boolean
): TurboData {
    let response: unknown;
    try {
        response = JSON.parse(stdout);
    } catch (cause) {
        throw new Error("Turbo could not plan CI: invalid JSON response", {
            cause,
        });
    }

    if (!isObject(response)) {
        throw new Error("Turbo could not plan CI: unexpected response shape");
    }
    if (Array.isArray(response.errors) && response.errors.length > 0) {
        throw new Error(
            `Turbo could not plan CI: ${JSON.stringify(response.errors)}`
        );
    }
    if (
        (response.errors !== undefined && !Array.isArray(response.errors)) ||
        !isTurboData(response.data) ||
        (requireAffected && !response.data.affectedPackages)
    ) {
        throw new Error("Turbo could not plan CI: unexpected response shape");
    }
    return response.data;
}

function validationScope(paths: readonly string[] | undefined) {
    if (!paths || paths.some((path) => path.startsWith(".github/"))) {
        return "full";
    }
    if (
        paths.some((path) =>
            [".gitignore", ".nvmrc", "package.json"].includes(path)
        )
    ) {
        return "workspaces";
    }
    return "affected";
}

export function planValidation(
    changedPaths: readonly string[] | undefined,
    data: TurboData
) {
    const scope = validationScope(changedPaths);
    const paths = changedPaths ?? [];
    const changed = (...files: string[]) =>
        files.some((file) => paths.includes(file));
    const changedUnder = (directory: string) =>
        paths.some((path) => path.startsWith(directory));

    const workspaces = data.packages.items.filter(({ name }) => name !== "//");
    const affected = new Set(
        data.affectedPackages?.items.map(({ name }) => name)
    );
    const isAffected = (name: string) =>
        scope !== "affected" || affected.has(name);
    const hasTask = (workspace: Workspace, script: string) =>
        workspace.tasks.items.some(
            ({ name, command }) => name === script && command
        );

    const checks = ["lint", "typecheck", "test", "build"].flatMap((script) => {
        const packages = workspaces
            .filter(
                (workspace) =>
                    isAffected(workspace.name) && hasTask(workspace, script)
            )
            .map(({ name }) => name)
            .join(" ");
        return packages ? [{ script, packages }] : [];
    });

    const migrationsChanged = changedUnder("pocketbase/migrations/");
    // The API's configure-station integration test launches the scripts workspace CLI.
    const stationCliChanged =
        changed(
            "packages/scripts/package.json",
            "packages/scripts/bin/run.js",
            "packages/scripts/src/configure-station.ts",
            "packages/scripts/src/content/pocketbase.ts"
        ) || changedUnder("packages/scripts/src/cli/");
    const integration = workspaces
        .filter(
            (workspace) =>
                hasTask(workspace, "test:integration") &&
                (isAffected(workspace.name) ||
                    (migrationsChanged &&
                        ["@beets/api", "@beets/scripts"].includes(
                            workspace.name
                        )) ||
                    (stationCliChanged && workspace.name === "@beets/api"))
        )
        .map(({ name }) => name)
        .join(" ");

    const images = [];
    // The API Dockerfile installs from the root lockfile and copies workspace manifests
    // and the runtime preparation script in addition to the API's Turbo dependencies.
    if (
        isAffected("@beets/api") ||
        changed(
            ".dockerignore",
            "Dockerfile.api",
            "package-lock.json",
            "packages/scripts/src/prepare-runtime.ts"
        ) ||
        paths.some((path) =>
            /^(apps|packages)\/[^/]+\/package\.json$/.test(path)
        )
    ) {
        images.push("api");
    }
    if (
        scope === "full" ||
        migrationsChanged ||
        changed(
            ".dockerignore",
            "Dockerfile.pocketbase",
            "pocketbase/entrypoint.sh"
        )
    ) {
        images.push("pocketbase");
    }

    return { fullRun: scope === "full", checks, integration, images };
}

function main() {
    const { CI_BASE: base, GITHUB_OUTPUT: output } = process.env;
    if (!output) {
        throw new Error("GITHUB_OUTPUT is required");
    }

    // PRs use the base of the checked-out merge commit and pushes use the previous tip.
    // A manual run or a push with unavailable/divergent history runs full validation.
    const canCompare =
        base != null &&
        /^[0-9a-f]{40}$/.test(base) &&
        spawnSync("git", ["merge-base", "--is-ancestor", base, "HEAD"])
            .status === 0;
    const paths = canCompare
        ? execFileSync(
              "git",
              ["diff", "--name-only", "-z", "--no-renames", base, "HEAD"],
              {
                  encoding: "utf8",
              }
          )
              .split("\0")
              .filter(Boolean)
        : undefined;

    const selectAffected = validationScope(paths) === "affected";
    const query = `query {
        packages { items { name tasks { items { name command } } } }
        ${selectAffected ? `affectedPackages(base: "${base}", head: "HEAD") { items { name } }` : ""}
    }`;
    const { devDependencies } = JSON.parse(
        readFileSync("package.json", "utf8")
    ) as {
        devDependencies: { turbo: string };
    };
    const data = parseTurboResponse(
        execFileSync(
            "npm",
            [
                "exec",
                "--yes",
                `--package=turbo@${devDependencies.turbo}`,
                "--",
                "turbo",
                "query",
                query,
            ],
            { encoding: "utf8" }
        ),
        selectAffected
    );

    const validation = planValidation(paths, data);
    console.log(JSON.stringify(validation, null, 2));
    const { checks, integration, images } = validation;
    appendFileSync(
        output,
        `checks=${JSON.stringify(checks)}\nintegration=${integration}\nimages=${JSON.stringify(images)}\n`
    );
}

if (import.meta.main) {
    main();
}
