import { configDefaults, defineConfig } from "vitest/config";
import { vitestDefaults } from "../../vitest.defaults.mjs";

const config = defineConfig({
    test: {
        ...vitestDefaults(import.meta.dirname),
        projects: [
            {
                test: {
                    exclude: [
                        ...configDefaults.exclude,
                        "**/*.integration.test.ts",
                    ],
                    include: [
                        "src/**/*.test.ts",
                        "test/factories/**/*.test.ts",
                    ],
                    name: "unit",
                },
            },
            {
                test: {
                    include: [
                        "src/**/*.integration.test.ts",
                        "test/integration/**/*.integration.test.ts",
                    ],
                    name: "integration",
                },
            },
        ],
    },
});

export { config as default };
