import { describe, expect, it } from "vitest";
import { ApiConfig } from "../config/api-config.js";

const env = {
    POCKETBASE_SUPERUSER_EMAIL: "admin@example.com",
    POCKETBASE_SUPERUSER_PASSWORD: "never-log-this-password",
};

describe("ApiConfig", () => {
    it("parses runtime defaults without trusting proxy headers", () => {
        const result = ApiConfig.parse(env);

        expect(result.isOk && result.value).toMatchObject({
            feedback: {},
            host: "0.0.0.0",
            localAuthoring: false,
            metricsHost: "127.0.0.1",
            metricsPort: 9464,
            port: 5657,
            requestTimeoutMs: 5000,
            trustProxy: false,
        });
    });

    it.each([
        ["development", "127.0.0.1", true],
        ["development", "::1", true],
        ["development", "localhost", true],
        ["development", "0.0.0.0", false],
        ["development", "192.0.2.1", false],
        ["production", "127.0.0.1", false],
        [undefined, "127.0.0.1", false],
    ])(
        "only enables local authoring in development on loopback (%s, %s)",
        (mode, host, enabled) => {
            const result = ApiConfig.parse({
                ...env,
                HOST: host,
                NODE_ENV: mode,
            });

            expect(result.isOk && result.value).toMatchObject({
                localAuthoring: enabled,
            });
        }
    );

    it.each([
        ["PORT", ""],
        ["PORT", "NaN"],
        ["PORT", "65536"],
        ["PORT", "1.5"],
        ["HOST", "bad host"],
        ["METRICS_HOST", "bad host"],
        ["METRICS_PORT", ""],
        ["METRICS_PORT", "0"],
        ["METRICS_PORT", "65536"],
        ["METRICS_PORT", "1.5"],
        ["METRICS_PORT", "NaN"],
        ["POCKETBASE_URL", "ftp://localhost"],
        ["POCKETBASE_URL", "http://secret:secret@localhost"],
        ["POCKETBASE_URL", "http://localhost/path"],
        ["POCKETBASE_SUPERUSER_PASSWORD", ""],
        ["POCKETBASE_SUPERUSER_EMAIL", ""],
        ["TRUST_PROXY", "true"],
        ["TRUST_PROXY", "1"],
        ["TRUST_PROXY", "loopback,"],
        ["FEEDBACK_MAX_REQUESTS", "0"],
        ["FEEDBACK_WINDOW_SECONDS", "-1"],
    ])(
        "rejects invalid %s configuration without retaining its value",
        (field, value) => {
            const result = ApiConfig.parse({ ...env, [field]: value });

            expect(result.isErr && result.error).toEqual({
                fields: [field],
                kind: "invalid-config",
            });
            expect(JSON.stringify(result)).not.toContain(
                env.POCKETBASE_SUPERUSER_PASSWORD
            );
        }
    );

    it("compiles explicit trusted proxy networks", () => {
        const result = ApiConfig.parse({
            ...env,
            TRUST_PROXY: "loopback, 192.0.2.0/24",
        });

        expect(result.isOk).toBe(true);

        if (!result.isOk || result.value.trustProxy === false) {
            return;
        }

        expect(result.value.trustProxy("127.0.0.1", 0)).toBe(true);
        expect(result.value.trustProxy("192.0.2.10", 0)).toBe(true);
        expect(result.value.trustProxy("198.51.100.2", 0)).toBe(false);
    });

    it("accepts explicit metrics listener settings", () => {
        const values = {
            ...env,
            METRICS_HOST: "0.0.0.0",
            METRICS_PORT: "9465",
        };

        const result = ApiConfig.parse(values);

        expect(result.isOk && result.value).toMatchObject({
            metricsHost: "0.0.0.0",
            metricsPort: 9465,
        });
    });
});
