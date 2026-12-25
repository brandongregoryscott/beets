import { defineConfig, globalIgnores } from "eslint/config";
import { typescriptConfig } from "@beets/eslint-config/typescript";

const config = defineConfig([
    globalIgnores(["dist/**", "eslint.config.mjs"]),
    typescriptConfig(import.meta.dirname),
    {
        files: ["src/**/*-controller.ts"],
        rules: {
            "@typescript-eslint/no-restricted-imports": [
                "error",
                {
                    paths: [
                        {
                            name: "pocketbase",
                            message:
                                "Inject a domain service into controllers.",
                        },
                    ],
                    patterns: [
                        {
                            group: ["**/*-store.js", "**/storage/**"],
                            message:
                                "Controllers call services; persistence belongs to stores.",
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ["src/**/*-service.ts"],
        rules: {
            "@typescript-eslint/no-restricted-imports": [
                "error",
                {
                    paths: [
                        {
                            name: "express",
                            message: "Keep HTTP concerns in controllers.",
                        },
                        {
                            name: "pocketbase",
                            message: "Keep SDK access in stores.",
                        },
                    ],
                    patterns: [
                        {
                            group: ["@nestjs/*"],
                            message:
                                "Keep Nest wiring in domain modules and controllers.",
                        },
                        {
                            group: ["**/*-controller.js", "**/storage/**"],
                            message:
                                "Services own application rules, independent of HTTP and SDK access.",
                        },
                        {
                            group: ["**/*-store.js"],
                            allowTypeImports: true,
                            message:
                                "Inject store interfaces; construct implementations in domain Nest modules.",
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ["src/**/*-store.ts"],
        rules: {
            "@typescript-eslint/no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: ["@nestjs/*"],
                            message:
                                "Keep Nest wiring in domain modules and controllers.",
                        },
                        {
                            group: ["**/*-controller.js", "**/*-service.js"],
                            message:
                                "Stores own persistence and must not depend on services or HTTP controllers.",
                        },
                    ],
                },
            ],
        },
    },
]);

export { config as default };
