import { defineConfig } from "vitest/config";
import { vitestSplitDefaults } from "../../vitest.defaults.mjs";

const config = defineConfig({
    test: vitestSplitDefaults(import.meta.dirname),
});

export { config as default };
