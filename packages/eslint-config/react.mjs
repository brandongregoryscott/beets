import { fixupConfigRules } from "@eslint/compat";
import { defineConfig } from "eslint/config";
import collationPlugin from "eslint-plugin-collation";
import reactPlugin from "eslint-plugin-react";
import reactHooksPlugin from "eslint-plugin-react-hooks";

const reactConfig = defineConfig([
    {
        files: ["**/*.{ts,tsx}"],
        extends: [
            defineConfig({
                plugins: {
                    collation: collationPlugin,
                },
                settings: {
                    react: { version: "19" },
                },
                extends: [
                    // eslint-plugin-react 7.37.5 uses legacy rule context methods.
                    ...fixupConfigRules(reactPlugin.configs.flat.recommended),
                    reactHooksPlugin.configs.flat.recommended,
                ],
                rules: {
                    "collation/no-jsx-returning-helpers": "error",
                    "collation/single-component-per-module": "error",
                    "no-restricted-syntax": [
                        "error",
                        {
                            selector:
                                'JSXAttribute[name.name=/^on[A-Z]/] > JSXExpressionContainer :matches(ArrowFunctionExpression, FunctionExpression, CallExpression[callee.property.name="bind"])',
                            message:
                                "Extract a named event handler before the JSX.",
                        },
                    ],
                    "react-hooks/exhaustive-deps": "error",
                    "react-hooks/rules-of-hooks": "error",
                    "react/display-name": "error",
                    "react/destructuring-assignment": ["error", "always"],
                    "react/hook-use-state": "error",
                    "react/jsx-boolean-value": ["error", "always"],
                    "react/jsx-handler-names": "error",
                    "react/jsx-no-constructed-context-values": "error",
                    "react/jsx-sort-props": "error",
                    "react/self-closing-comp": "error",
                    "react/react-in-jsx-scope": "off",
                    "react/prop-types": "off",
                    "react/no-unescaped-entities": "off",
                },
            }),
        ],
    },
]);

export { reactConfig };
