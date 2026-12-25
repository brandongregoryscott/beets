import { defineConfig, globalIgnores } from "eslint/config";
import { typescriptConfig } from "@beets/eslint-config/typescript";

const config = defineConfig([
    globalIgnores(["tmp/**", "eslint.config.mjs"]),
    typescriptConfig(import.meta.dirname),
    { files: ["src/**/*.ts"], rules: { "no-console": "off" } },
]);

export { config as default };
