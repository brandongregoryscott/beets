import stylisticPlugin from "@stylistic/eslint-plugin";
import vitest from "@vitest/eslint-plugin";

const DECLARATION_TYPES = [
    "const",
    "let",
    "var",
    "using",
    "type",
    "interface",
    "enum",
    "function",
    "class",
    "function-overload",
];

// Export lists stay grouped; inline exported declarations still need separation.
const EXPORT_LIST = {
    selector: "ExportNamedDeclaration[declaration=null], ExportAllDeclaration",
};

// Callback-based route handlers and event listeners also form readable blocks.
const CALLBACK_BLOCK = {
    selector:
        "ExpressionStatement:has(CallExpression.expression > :matches(ArrowFunctionExpression, FunctionExpression))",
};

// Ordinary local variables may stay grouped; rule order makes this exception
// narrower than the boundaries around uppercase constants and function helpers.
const LOCAL_VARIABLES = {
    selector:
        ":matches(BlockStatement, SwitchCase, StaticBlock) > VariableDeclaration",
};

const UPPERCASE_CONSTANT = {
    selector:
        'VariableDeclaration[kind="const"]:has(VariableDeclarator > Identifier.id[name=/^[A-Z][A-Z0-9_]*$/])',
};

const FUNCTION_VARIABLE = {
    selector:
        "VariableDeclaration:has(VariableDeclarator > :matches(ArrowFunctionExpression, FunctionExpression).init)",
};

const STATEMENT_PADDING = [
    { blankLine: "always", prev: "*", next: DECLARATION_TYPES },
    { blankLine: "always", prev: DECLARATION_TYPES, next: "*" },
    { blankLine: "any", prev: LOCAL_VARIABLES, next: LOCAL_VARIABLES },
    { blankLine: "always", prev: "*", next: UPPERCASE_CONSTANT },
    { blankLine: "always", prev: UPPERCASE_CONSTANT, next: "*" },
    { blankLine: "always", prev: "*", next: FUNCTION_VARIABLE },
    { blankLine: "always", prev: FUNCTION_VARIABLE, next: "*" },
    { blankLine: "always", prev: "*", next: "block-like" },
    { blankLine: "always", prev: "block-like", next: "*" },
    { blankLine: "always", prev: "*", next: CALLBACK_BLOCK },
    { blankLine: "always", prev: CALLBACK_BLOCK, next: "*" },
    { blankLine: "always", prev: "*", next: "if" },
    { blankLine: "always", prev: "if", next: "*" },
    { blankLine: "always", prev: "*", next: "return" },
    { blankLine: "always", prev: "*", next: "import" },
    { blankLine: "always", prev: "import", next: "*" },
    { blankLine: "never", prev: "import", next: "import" },
    { blankLine: "always", prev: "*", next: "export" },
    { blankLine: "always", prev: "export", next: "*" },
    { blankLine: "never", prev: EXPORT_LIST, next: EXPORT_LIST },
    {
        blankLine: "never",
        prev: "function-overload",
        next: ["function-overload", "function"],
    },
];

// Vitest's padding rules recognize Playwright's test.* calls too.
// Include Node's hook names and Vitest's suite alias as well.
const ADDITIONAL_TEST_BLOCK = {
    selector:
        "ExpressionStatement[expression.callee.name=/^(before|after|suite)$/]",
};

const spacingConfig = [
    {
        files: ["**/*.{js,mjs,mts,ts,tsx}"],
        plugins: { "@stylistic": stylisticPlugin },
        rules: {
            "@stylistic/padding-line-between-statements": [
                "error",
                ...STATEMENT_PADDING,
            ],
            "@stylistic/lines-between-class-members": [
                "error",
                "always",
                { exceptAfterOverload: true },
            ],
            "@stylistic/no-multiple-empty-lines": [
                "error",
                { max: 1, maxBOF: 0, maxEOF: 0 },
            ],
        },
    },
    {
        files: [
            "**/*.{test,spec}.{js,mjs,mts,ts,tsx}",
            "**/{test,tests}/**/*.{js,mjs,mts,ts,tsx}",
        ],
        plugins: { vitest },
        rules: {
            "@stylistic/padding-line-between-statements": [
                "error",
                ...STATEMENT_PADDING,
                { blankLine: "always", prev: "*", next: ADDITIONAL_TEST_BLOCK },
                { blankLine: "always", prev: ADDITIONAL_TEST_BLOCK, next: "*" },
            ],
            "vitest/require-top-level-describe": [
                "error",
                { maxNumberOfTopLevelDescribes: 1 },
            ],
            "vitest/padding-around-describe-blocks": "error",
            "vitest/padding-around-test-blocks": "error",
            "vitest/padding-around-before-all-blocks": "error",
            "vitest/padding-around-before-each-blocks": "error",
            "vitest/padding-around-after-all-blocks": "error",
            "vitest/padding-around-after-each-blocks": "error",
        },
    },
];

export { spacingConfig };
