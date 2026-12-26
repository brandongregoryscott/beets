import { resolve } from "node:path";

function vitestDefaults(workspaceDirectory: string) {
    return {
        fsModuleCachePath: resolve(
            workspaceDirectory,
            "node_modules/.vitest-cache"
        ),
        hookTimeout: 15_000,
        testTimeout: 30_000,
    };
}

/** Defaults plus separate projects for unit and *.integration.test.ts files. */
function vitestSplitDefaults(workspaceDirectory: string) {
    const integration = "{src,test}/**/*.integration.test.ts";

    return {
        ...vitestDefaults(workspaceDirectory),
        projects: [
            {
                test: {
                    exclude: [integration],
                    include: ["src/**/*.test.ts"],
                    name: "unit",
                },
            },
            { test: { include: [integration], name: "integration" } },
        ],
    };
}

export { vitestDefaults, vitestSplitDefaults };
