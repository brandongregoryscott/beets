import { deepStrictEqual, throws } from "node:assert/strict";
import { test } from "node:test";
import { parseTurboResponse, planValidation } from "./ci-plan.mts";

function turboData(...affected: string[]) {
    const workspaces = ["@beets/api", "@beets/scripts", "@beets/web"];
    return {
        packages: {
            items: workspaces.map((name) => ({
                name,
                tasks: {
                    items: [
                        { name: "test", command: "vitest run" },
                        {
                            name: "test:integration",
                            command:
                                name === "@beets/web"
                                    ? null
                                    : "vitest run --project integration",
                        },
                    ],
                },
            })),
        },
        affectedPackages: { items: affected.map((name) => ({ name })) },
    };
}

test("a web source change selects only web checks", () => {
    deepStrictEqual(
        planValidation(["apps/web/src/app.ts"], turboData("@beets/web")),
        {
            fullRun: false,
            checks: [{ script: "test", packages: "@beets/web" }],
            integration: "",
            images: [],
        }
    );
});

test("a PocketBase migration selects both integration suites and the PocketBase image", () => {
    deepStrictEqual(
        planValidation(["pocketbase/migrations/example.js"], turboData("//")),
        {
            fullRun: false,
            checks: [],
            integration: "@beets/api @beets/scripts",
            images: ["pocketbase"],
        }
    );
});

test("a station CLI change also selects the API integration suite", () => {
    deepStrictEqual(
        planValidation(
            ["packages/scripts/src/configure-station.ts"],
            turboData("@beets/scripts")
        ),
        {
            fullRun: false,
            checks: [{ script: "test", packages: "@beets/scripts" }],
            integration: "@beets/api @beets/scripts",
            images: [],
        }
    );
});

test("a workflow change selects full validation", () => {
    deepStrictEqual(planValidation([".github/workflows/ci.mts"], turboData()), {
        fullRun: true,
        checks: [
            {
                script: "test",
                packages: "@beets/api @beets/scripts @beets/web",
            },
        ],
        integration: "@beets/api @beets/scripts",
        images: ["api", "pocketbase"],
    });
});

test("rejects a Turbo response without the nested task collection", () => {
    const result = {
        data: { packages: { items: [{ name: "@beets/web", tasks: {} }] } },
    };
    throws(
        () => parseTurboResponse(JSON.stringify(result), false),
        /Turbo could not plan CI: unexpected response shape/
    );
});

test("requires affected packages when a range was queried", () => {
    const { packages } = turboData();
    const result = JSON.stringify({ data: { packages } });
    deepStrictEqual(parseTurboResponse(result, false), { packages });
    throws(
        () => parseTurboResponse(result, true),
        /Turbo could not plan CI: unexpected response shape/
    );
});
