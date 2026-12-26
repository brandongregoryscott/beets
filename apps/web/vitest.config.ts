import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import { vitestDefaults } from "../../vitest.defaults.mjs";

const config = defineConfig({
    resolve: {
        alias: {
            "@": resolve(import.meta.dirname, "./src"),
        },
    },
    test: {
        ...vitestDefaults(import.meta.dirname),
        environment: "node",
        globals: true,
    },
});

export { config as default };
