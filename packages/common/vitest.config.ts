import { defineConfig } from "vitest/config";
import { vitestDefaults } from "../../vitest.defaults.mjs";

const config = defineConfig({
    test: {
        ...vitestDefaults(import.meta.dirname),
    },
});

export { config as default };
