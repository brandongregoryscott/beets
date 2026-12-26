import { defineConfig } from "eslint/config";
import tsEslint from "typescript-eslint";
import vitest from "@vitest/eslint-plugin";
import collationPlugin from "eslint-plugin-collation";
import importPlugin from "eslint-plugin-import-x";
import perfectionistPlugin from "eslint-plugin-perfectionist";
import unicornPlugin from "eslint-plugin-unicorn";
import { spacingConfig } from "./spacing.mjs";

const typescriptConfig = (tsconfigRootDir) =>
    defineConfig([
        {
            files: ["**/*.{ts,tsx,mts}"],
            extends: [
                {
                    rules: {
                        curly: ["error", "all"],
                        eqeqeq: [
                            "error",
                            "always",
                            {
                                null: "ignore",
                            },
                        ],
                        "no-console": "error",
                        "no-else-return": ["error", { allowElseIf: false }],
                        "no-nested-ternary": "error",
                        "no-new-wrappers": "error",
                        "no-useless-rename": "error",
                        "id-length": [
                            "error",
                            {
                                exceptions: [],
                                min: 2,
                                properties: "never",
                            },
                        ],
                        "no-var": "error",
                        "prefer-destructuring": [
                            "error",
                            {
                                array: true,
                                object: true,
                            },
                        ],
                    },
                },
                {
                    plugins: {
                        "@typescript-eslint": tsEslint.plugin,
                    },
                    languageOptions: {
                        parser: tsEslint.parser,
                        parserOptions: {
                            ecmaFeatures: {
                                jsx: true,
                            },
                            project: true,
                            tsconfigRootDir,
                        },
                    },
                    rules: {
                        "@typescript-eslint/await-thenable": "error",
                        "@typescript-eslint/consistent-type-definitions": "off",
                        "@typescript-eslint/consistent-type-exports": "error",
                        "@typescript-eslint/consistent-type-imports": "error",
                        "@typescript-eslint/explicit-member-accessibility": [
                            "error",
                            {
                                accessibility: "no-public",
                            },
                        ],
                        "@typescript-eslint/no-floating-promises": "error",
                        "@typescript-eslint/no-misused-promises": [
                            "error",
                            // React ignores what event handlers return.
                            { checksVoidReturn: { attributes: false } },
                        ],
                        "@typescript-eslint/no-non-null-assertion": "error",
                        "@typescript-eslint/naming-convention": [
                            "error",
                            {
                                selector: "interface",
                                format: ["PascalCase"],
                                custom: { regex: "^I[A-Z]", match: true },
                            },
                        ],
                        "@typescript-eslint/return-await": [
                            "error",
                            "in-try-catch",
                        ],
                        "@typescript-eslint/strict-boolean-expressions": [
                            "error",
                            {
                                allowNullableObject: false,
                                allowNumber: false,
                                allowString: false,
                            },
                        ],
                        "@typescript-eslint/unbound-method": "error",
                    },
                },
                {
                    plugins: {
                        collation: collationPlugin,
                    },
                    rules: {
                        "collation/consistent-filename-casing": [
                            "error",
                            {
                                casing: "kebab-case",
                                ignore: [
                                    "*.test.ts",
                                    "vite.config.ts",
                                    "vitest.config.ts",
                                ],
                            },
                        ],
                        "collation/exhaustive-index": "error",
                        "collation/export-matches-filename": [
                            "error",
                            {
                                casing: "kebab-case",
                                ignore: [
                                    "index.ts",
                                    "vite.config.ts",
                                    "vitest.config.ts",
                                ],
                            },
                        ],
                        "collation/group-exports": "error",
                        "collation/no-default-export": "error",
                        "collation/no-dependency-reexports": "error",
                        "collation/no-destructured-parameter": "error",
                        "collation/no-inline-export": "error",
                        "collation/no-inline-object-type": "error",
                        "collation/prefer-lodash": [
                            "error",
                            {
                                methods: [
                                    "isEmpty",
                                    "sortBy",
                                    "uniq",
                                    "clamp",
                                    "compact",
                                    "sum",
                                    "sumBy",
                                    "chunk",
                                    "groupBy",
                                    "isNumber",
                                    "isString",
                                    "isFunction",
                                    "isBoolean",
                                ],
                                module: "lodash-es",
                            },
                        ],
                        "collation/prefer-native-private-syntax": "error",
                        "collation/sort-dependency-list": "error",
                        "collation/sort-exports": "error",
                        "collation/sort-module": "error",
                    },
                },
                {
                    plugins: {
                        perfectionist: perfectionistPlugin,
                    },
                    rules: {
                        "perfectionist/sort-classes": [
                            "error",
                            {
                                fallbackSort: { type: "unsorted" },
                                groups: [
                                    "readonly-property",
                                    "static-property",
                                    "property",
                                    "private-property",
                                    "constructor",
                                    "abstract-method",
                                    "static-method",
                                    ["get-method", "set-method"],
                                    "method",
                                    "private-static-method",
                                    "private-method",
                                ],
                                ignoreCase: true,
                                newlinesBetween: "ignore",
                                newlinesInside: "ignore",
                                order: "asc",
                                partitionByComment: false,
                                partitionByNewLine: false,
                                specialCharacters: "keep",
                                type: "alphabetical",
                            },
                        ],
                        "perfectionist/sort-exports": "error",
                        "perfectionist/sort-imports": [
                            "error",
                            { newlinesBetween: 0 },
                        ],
                        "perfectionist/sort-interfaces": "error",
                        "perfectionist/sort-intersection-types": "error",
                        "perfectionist/sort-object-types": "error",
                        "perfectionist/sort-objects": "error",
                        "perfectionist/sort-switch-case": "error",
                        "perfectionist/sort-union-types": "error",
                    },
                },
                {
                    plugins: {
                        "import-x": importPlugin,
                    },
                    rules: {
                        "import-x/consistent-type-specifier-style": [
                            "error",
                            "prefer-top-level",
                        ],
                        "import-x/no-duplicates": "error",
                    },
                },
                {
                    plugins: {
                        unicorn: unicornPlugin,
                    },
                    rules: {
                        "unicorn/prefer-early-return": "error",
                    },
                },
            ],
        },
        ...spacingConfig,
        {
            // Allows vi.mocked(Service.method) and expect(Service.method).
            files: [
                "**/*.{test,spec}.{ts,tsx,mts}",
                "**/{test,tests}/**/*.{ts,tsx,mts}",
            ],
            plugins: { vitest },
            rules: {
                "@typescript-eslint/unbound-method": "off",
                "vitest/unbound-method": "error",
            },
        },
        {
            files: ["**/*.{ts,tsx,mts}"],
            ignores: ["**/*.{test,spec}.{ts,tsx,mts}"],
            rules: {
                "max-lines": ["error", 500],
            },
        },
    ]);

export { typescriptConfig };
