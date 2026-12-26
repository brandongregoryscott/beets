import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";

/** Workspaces with a test:integration script. */
export const integrationWorkspaces = ["@beets/api", "@beets/scripts"];

/** The API image also installs from the root lockfile and every workspace manifest. */
const API_IMAGE_INPUTS = new RegExp(
    [
        /^\.dockerignore$/,
        /^Dockerfile\.api$/,
        /^package-lock\.json$/,
        /^(apps|packages)\/[^/]+\/package\.json$/,
    ]
        .map(({ source }) => source)
        .join("|")
);

/** "full" also builds the PocketBase image, which no workspace covers. */
type Scope = "full" | "all-workspaces" | "affected";

/** Without a diff to compare, or when CI itself changes, everything runs. */
export function validationScope(paths: readonly string[] | undefined): Scope {
    if (!paths || paths.some((path) => path.startsWith(".github/"))) {
        return "full";
    }
    return paths.some((path) =>
        [".gitignore", ".nvmrc", "package.json"].includes(path)
    )
        ? "all-workspaces"
        : "affected";
}

/** `selected` holds the affected workspaces, or all of them for wider scopes. */
export function planValidation(
    changedPaths: readonly string[] | undefined,
    selected: readonly string[]
) {
    const full = validationScope(changedPaths) === "full";
    const changed = (pattern: RegExp) =>
        changedPaths?.some((path) => pattern.test(path)) ?? false;
    const migrations = changed(/^pocketbase\/migrations\//);

    const images = [];
    if (selected.includes("@beets/api") || changed(API_IMAGE_INPUTS)) {
        images.push("api");
    }
    if (
        full ||
        migrations ||
        changed(
            /^(\.dockerignore|Dockerfile\.pocketbase|pocketbase\/entrypoint\.sh)$/
        )
    ) {
        images.push("pocketbase");
    }

    return {
        packages: selected.join(" "),
        integration: integrationWorkspaces
            .filter((name) => migrations || selected.includes(name))
            .join(" "),
        images,
    };
}

/** Runs before npm ci, so Turbo comes from npm at the pinned version. */
function selectWorkspaces(scope: Scope, base = ""): string[] {
    const { devDependencies } = JSON.parse(
        readFileSync("package.json", "utf8")
    ) as { devDependencies: { turbo: string } };
    const args = [
        "exec",
        "--yes",
        `--package=turbo@${devDependencies.turbo}`,
        "--",
        "turbo",
        "ls",
        "--output=json",
    ];
    if (scope === "affected") {
        args.push("--affected");
    }
    const { packages } = JSON.parse(
        execFileSync("npm", args, {
            encoding: "utf8",
            env: {
                ...process.env,
                TURBO_SCM_BASE: base,
                TURBO_SCM_HEAD: "HEAD",
            },
        })
    ) as { packages: { items: { name: string }[] } };

    return packages.items.map(({ name }) => name);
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
              { encoding: "utf8" }
          )
              .split("\0")
              .filter(Boolean)
        : undefined;

    const plan = planValidation(
        paths,
        selectWorkspaces(validationScope(paths), base)
    );
    console.log(JSON.stringify(plan, null, 2));
    appendFileSync(
        output,
        `packages=${plan.packages}\nintegration=${plan.integration}\nimages=${JSON.stringify(plan.images)}\n`
    );
}

if (import.meta.main) {
    main();
}
