import { defineConfig, globalIgnores } from "eslint/config";
import { typescriptConfig } from "@beets/eslint-config/typescript";

const config = defineConfig([
    globalIgnores(["dist/**", "eslint.config.mjs"]),
    typescriptConfig(import.meta.dirname),
    {
        // The testing subpath has its own entry point and dev dependency.
        files: ["src/index.ts"],
        rules: {
            "collation/exhaustive-index": [
                "error",
                { except: ["testing/index.ts"] },
            ],
        },
    },
    {
        files: ["src/testing/index.ts"],
        rules: {
            "collation/exhaustive-index": [
                "error",
                { except: ["isolate-build.ts"] },
            ],
        },
    },
]);

export { config as default };
