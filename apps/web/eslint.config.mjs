import { defineConfig, globalIgnores } from "eslint/config";
import { typescriptConfig } from "@beets/eslint-config/typescript";
import { reactConfig } from "@beets/eslint-config/react";

const config = defineConfig([
    globalIgnores(["dist/**", "**/generated/**", "eslint.config.mjs"]),
    typescriptConfig(import.meta.dirname),
    reactConfig,
    {
        files: ["**/*.{ts,tsx,mts}"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    paths: [
                        {
                            name: "pocketbase",
                            message:
                                "Use the custom API; PocketBase belongs to the backend.",
                        },
                    ],
                    patterns: [
                        {
                            group: ["**/pocketbase"],
                            message:
                                "Frontend contracts must not depend on PocketBase types or clients.",
                        },
                    ],
                },
            ],
        },
    },
]);

export { config as default };
