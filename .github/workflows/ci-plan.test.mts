import { deepStrictEqual, equal } from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
    integrationWorkspaces,
    planValidation,
    validationScope,
} from "./ci-plan.mts";

test("a web source change selects only web checks", () => {
    deepStrictEqual(planValidation(["apps/web/src/app.ts"], ["@beets/web"]), {
        packages: "@beets/web",
        integration: "",
        images: [],
    });
});

test("a PocketBase migration selects both integration suites and the PocketBase image", () => {
    deepStrictEqual(planValidation(["pocketbase/migrations/example.js"], []), {
        packages: "",
        integration: "@beets/api @beets/scripts",
        images: ["pocketbase"],
    });
});

test("a workspace manifest change rebuilds the API image", () => {
    const { images } = planValidation(
        ["apps/web/package.json"],
        ["@beets/web"]
    );
    deepStrictEqual(images, ["api"]);
});

test("root config changes select every workspace", () => {
    equal(validationScope(["package.json"]), "all-workspaces");
});

test("other changes select only affected workspaces", () => {
    equal(validationScope(["apps/web/src/app.ts"]), "affected");
});

test("CI changes and unknown history select full validation", () => {
    equal(validationScope([".github/workflows/ci.mts"]), "full");
    equal(validationScope(undefined), "full");
    deepStrictEqual(planValidation(undefined, ["@beets/api", "@beets/web"]), {
        packages: "@beets/api @beets/web",
        integration: "@beets/api",
        images: ["api", "pocketbase"],
    });
});

test("lists every workspace that has integration tests", () => {
    const names = globSync("{apps,packages}/*/package.json")
        .map((path) => JSON.parse(readFileSync(path, "utf8")))
        .filter(({ scripts }) => scripts?.["test:integration"])
        .map(({ name }) => name);
    deepStrictEqual(names.sort(), [...integrationWorkspaces].sort());
});
