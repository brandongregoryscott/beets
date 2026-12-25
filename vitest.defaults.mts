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

export { vitestDefaults };
