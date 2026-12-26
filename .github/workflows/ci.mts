import { concat, conditions, expr, fromJSON, job, step, workflow } from "gagen";

const matrixImage = expr("matrix.image");
const matrixScript = expr("matrix.script");

const checkout = step({ uses: "actions/checkout@v7.0.1" });

const setupNode = (after: typeof checkout) =>
    step.dependsOn(after)({
        uses: "actions/setup-node@v7.1.0",
        with: {
            "node-version-file": ".nvmrc",
            cache: "npm",
        },
    });

const install = step.dependsOn(setupNode(checkout))({
    name: "Install dependencies",
    run: "npm ci --prefer-offline",
});

const checkoutHistory = step({
    uses: "actions/checkout@v7.0.1",
    with: { "fetch-depth": 0, filter: "blob:none" },
});

const selectWork = step.dependsOn(setupNode(checkoutHistory))({
    id: "select",
    name: "Select affected validation",
    env: {
        CI_BASE: expr(
            "github.event.pull_request.base.sha || github.event.before"
        ),
    },
    run: "node .github/workflows/ci-plan.mts",
    outputs: ["packages", "integration", "images"],
});

const plan = job("plan", {
    name: "plan",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    steps: [selectWork],
    outputs: {
        packages: selectWork.outputs.packages,
        integration: selectWork.outputs.integration,
        images: selectWork.outputs.images,
    },
});

const hasChecks = plan.outputs.packages.notEquals("");
const hasIntegration = plan.outputs.integration.notEquals("");
const hasContainers = plan.outputs.images.notEquals("[]");

const workflowCheck = job("workflow", {
    name: "workflow",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    steps: [
        step.dependsOn(install)({
            name: "Check workflow source and generation",
            run: `npm run ci:typecheck
npm run ci:lint
npm run ci:check
node --test .github/workflows/ci-plan.test.mts
npm exec prettier -- --check '.github/workflows/*.mts' .github/tsconfig.json .github/eslint.config.mjs`,
        }),
        step({
            uses: "docker://rhysd/actionlint@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667",
            with: { args: "-color .github/workflows/ci.generated.yml" },
        }),
    ],
});

const format = job("format", {
    name: "format",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    steps: [
        step.dependsOn(install)({
            name: "Check repository formatting",
            run: "npm run format",
        }),
    ],
});

const installWithHistory = step.dependsOn(setupNode(checkoutHistory))({
    name: "Install dependencies",
    run: "npm ci --prefer-offline",
});

const quality = job("quality", {
    name: "quality",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    steps: [
        installWithHistory,
        step.dependsOn(installWithHistory)({
            name: "Check for unused code",
            run: "npm run unused",
        }),
        step.dependsOn(installWithHistory)({
            name: "Check for new duplicate code",
            run: "npm run duplicates",
        }),
    ],
});

const runFilteredCheck = `read -r -a packages <<< "$PACKAGES"
npm run "$SCRIPT" -- "\${packages[@]/#/--filter=}"`;

const checks = job("checks", {
    name: matrixScript,
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    if: hasChecks,
    strategy: {
        failFast: false,
        matrix: { script: ["lint", "typecheck", "test", "build"] },
    },
    steps: [
        step.dependsOn(install)({
            name: "Run check",
            env: {
                SCRIPT: matrixScript,
                PACKAGES: plan.outputs.packages,
            },
            run: runFilteredCheck,
        }),
    ],
});

const containers = job("containers", {
    name: concat("container (", matrixImage, ")"),
    runsOn: "ubuntu-latest",
    timeoutMinutes: 30,
    if: hasContainers,
    strategy: {
        failFast: false,
        matrix: { image: fromJSON(plan.outputs.images) },
    },
    steps: [
        checkout,
        step({ uses: "docker/setup-buildx-action@v4.4.1" }),
        step({
            name: "Build image",
            uses: "docker/build-push-action@v7.4.0",
            with: {
                context: ".",
                file: concat("Dockerfile.", matrixImage),
                push: false,
                "build-args": concat("SOURCE_VERSION=", expr("github.sha")),
                "cache-from": concat("type=gha,scope=", matrixImage),
                "cache-to": concat("type=gha,mode=max,scope=", matrixImage),
            },
        }),
    ],
});

const integration = job("integration", {
    name: "integration",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    if: hasIntegration,
    steps: [
        step.dependsOn(install)({
            name: "Install verified PocketBase",
            run: `mkdir -p "$RUNNER_TEMP/pocketbase"
curl --fail --location --retry 3 https://github.com/pocketbase/pocketbase/releases/download/v0.36.7/pocketbase_0.36.7_linux_amd64.zip -o "$RUNNER_TEMP/pocketbase.zip"
echo "0e4f28b0447a964dc25d82af28e682097a80457f7bc89a83d29e243e17898ef8  $RUNNER_TEMP/pocketbase.zip" | sha256sum -c -
unzip "$RUNNER_TEMP/pocketbase.zip" pocketbase -d "$RUNNER_TEMP/pocketbase"
echo "POCKETBASE_BINARY=$RUNNER_TEMP/pocketbase/pocketbase" >> "$GITHUB_ENV"`,
        }),
        step({
            name: "Install ffmpeg",
            run: "sudo apt-get update && sudo apt-get install --yes --no-install-recommends ffmpeg",
        }),
        step({
            name: "Run disposable integration tests",
            env: {
                SCRIPT: "test:integration",
                PACKAGES: plan.outputs.integration,
            },
            run: runFilteredCheck,
        }),
    ],
});

const ci = job("ci", {
    name: "ci",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 5,
    needs: [
        plan,
        workflowCheck,
        format,
        quality,
        checks,
        integration,
        containers,
    ],
    if: conditions.status.always(),
    steps: [
        step({
            name: "Require planned validation to succeed",
            env: {
                PLAN: expr("needs.plan.result"),
                WORKFLOW: expr("needs.workflow.result"),
                FORMAT: expr("needs.format.result"),
                QUALITY: expr("needs.quality.result"),
                CHECKS: expr("needs.checks.result"),
                INTEGRATION: expr("needs.integration.result"),
                CONTAINERS: expr("needs.containers.result"),
                EXPECT_CHECKS: hasChecks.toString(),
                EXPECT_INTEGRATION: hasIntegration.toString(),
                EXPECT_CONTAINERS: hasContainers.toString(),
            },
            run: `require_result() {
    local job="$1" result="$2" expected=success
    if [[ "\${3:-true}" == false ]]; then
        expected=skipped
    fi
    if [[ "$result" != "$expected" ]]; then
        echo "$job: expected $expected, got $result"
        exit 1
    fi
}

require_result plan "$PLAN"
require_result workflow "$WORKFLOW"
require_result format "$FORMAT"
require_result quality "$QUALITY"
require_result checks "$CHECKS" "$EXPECT_CHECKS"
require_result integration "$INTEGRATION" "$EXPECT_INTEGRATION"
require_result containers "$CONTAINERS" "$EXPECT_CONTAINERS"`,
        }),
    ],
});

const release = job("release", {
    name: "release",
    runsOn: "ubuntu-latest",
    timeoutMinutes: 15,
    needs: [ci],
    // Unaffected jobs are skipped, which would also skip this job without a status function.
    if: conditions.status
        .cancelled()
        .not()
        .and(expr("needs.ci.result").equals("success"))
        .and(conditions.isEvent("push"))
        .and(conditions.isBranch("main")),
    permissions: {
        contents: "write",
        issues: "write",
        "pull-requests": "write",
    },
    steps: [
        step.dependsOn(installWithHistory)({
            name: "Tag and publish GitHub release",
            env: { GITHUB_TOKEN: expr("secrets.GITHUB_TOKEN") },
            run: "npm exec semantic-release",
        }),
    ],
});

workflow({
    name: "CI",
    on: {
        push: { branches: ["main"] },
        pull_request: { branches: ["main"] },
        workflow_dispatch: {},
    },
    permissions: { contents: "read" },
    concurrency: {
        group: concat(
            expr("github.workflow"),
            "-",
            expr("github.event_name"),
            "-",
            expr("github.ref")
        ).toString(),
        cancelInProgress: conditions.isEvent("push").not().toString(),
    },
    defaults: { run: { shell: "bash" } },
    jobs: [
        plan,
        workflowCheck,
        format,
        quality,
        checks,
        integration,
        containers,
        ci,
        release,
    ],
}).writeOrLint({
    filePath: new URL("./ci.generated.yml", import.meta.url),
    header: "# Generated by ci.mts. Run npm run ci:generate; do not edit directly.",
});
