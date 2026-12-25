import type Result from "true-myth/result";
import { isEmpty } from "lodash-es";
import { isIP } from "node:net";
import proxyaddr from "proxy-addr";
import { err, ok } from "true-myth/result";

type TrustProxy = ((address: string, hop: number) => boolean) | false;

type FeedbackOverrides = { maxRequests?: number; windowSeconds?: number };

type RuntimeConfig = {
    checkIntervalMs: number;
    feedback: FeedbackOverrides;
    host: string;
    localAuthoring: boolean;
    metricsHost: string;
    metricsPort: number;
    pocketbaseUrl: string;
    port: number;
    refreshMarginSeconds: number;
    requestTimeoutMs: number;
    shutdownTimeoutMs: number;
    songWriteToken?: string;
    startupTimeoutMs: number;
    superuserEmail: string;
    superuserPassword: string;
    trustProxy: TrustProxy;
};

type ConfigError = { fields: string[]; kind: "invalid-config" };

class ApiConfig {
    static parse(env: NodeJS.ProcessEnv): Result<RuntimeConfig, ConfigError> {
        const fields: string[] = [];

        const number = (key: string, fallback: number, max: number): number => {
            const raw = env[key];

            if (raw == null) {
                return fallback;
            }

            const value = Number(raw);

            if (
                !/^\d+$/.test(raw) ||
                !Number.isSafeInteger(value) ||
                value < 1 ||
                value > max
            ) {
                fields.push(key);

                return fallback;
            }

            return value;
        };

        const host = env.HOST ?? "0.0.0.0";

        if (isIP(host) === 0 && host !== "localhost") {
            fields.push("HOST");
        }

        const metricsHost = env.METRICS_HOST ?? "127.0.0.1";

        if (isIP(metricsHost) === 0 && metricsHost !== "localhost") {
            fields.push("METRICS_HOST");
        }

        const pocketbaseUrl = env.POCKETBASE_URL ?? "http://127.0.0.1:8090";

        try {
            const url = new URL(pocketbaseUrl);

            if (
                !["http:", "https:"].includes(url.protocol) ||
                !isEmpty(url.username) ||
                !isEmpty(url.password) ||
                url.pathname !== "/" ||
                !isEmpty(url.search) ||
                !isEmpty(url.hash)
            ) {
                fields.push("POCKETBASE_URL");
            }
        } catch {
            fields.push("POCKETBASE_URL");
        }

        const superuserEmail = env.POCKETBASE_SUPERUSER_EMAIL ?? "";
        const superuserPassword = env.POCKETBASE_SUPERUSER_PASSWORD ?? "";

        if (isEmpty(superuserEmail.trim())) {
            fields.push("POCKETBASE_SUPERUSER_EMAIL");
        }

        if (isEmpty(superuserPassword)) {
            fields.push("POCKETBASE_SUPERUSER_PASSWORD");
        }

        let trustProxy: TrustProxy = false;
        const rawProxy = env.TRUST_PROXY;

        if (rawProxy != null && !isEmpty(rawProxy) && rawProxy !== "false") {
            try {
                // Explicit networks only. Never trust arbitrary hop counts or
                // accept a client-supplied leftmost X-Forwarded-For value.
                const networks = rawProxy
                    .split(",")
                    .map((value) => value.trim());

                if (
                    networks.some(
                        (network) => isEmpty(network) || /^\d+$/.test(network)
                    )
                ) {
                    fields.push("TRUST_PROXY");
                } else {
                    trustProxy = proxyaddr.compile(networks);
                }
            } catch {
                fields.push("TRUST_PROXY");
            }
        }

        const config: RuntimeConfig = {
            ...(env.SONG_WRITE_TOKEN == null ||
            isEmpty(env.SONG_WRITE_TOKEN.trim())
                ? {}
                : { songWriteToken: env.SONG_WRITE_TOKEN }),
            checkIntervalMs: 15000,
            feedback: {
                ...(env.FEEDBACK_MAX_REQUESTS == null
                    ? {}
                    : {
                          maxRequests: number(
                              "FEEDBACK_MAX_REQUESTS",
                              2,
                              1_000_000
                          ),
                      }),
                ...(env.FEEDBACK_WINDOW_SECONDS == null
                    ? {}
                    : {
                          windowSeconds: number(
                              "FEEDBACK_WINDOW_SECONDS",
                              60,
                              86400
                          ),
                      }),
            },
            host,
            localAuthoring:
                env.NODE_ENV === "development" &&
                ["127.0.0.1", "::1", "localhost"].includes(host),
            metricsHost,
            metricsPort: number("METRICS_PORT", 9464, 65535),
            pocketbaseUrl,
            port: number("PORT", 3535, 65535),
            refreshMarginSeconds: 300,
            requestTimeoutMs: 5000,
            shutdownTimeoutMs: 10000,
            startupTimeoutMs: 15000,
            superuserEmail,
            superuserPassword,
            trustProxy,
        };

        return !isEmpty(fields)
            ? err({ fields, kind: "invalid-config" })
            : ok(config);
    }
}

export { ApiConfig };
export type { FeedbackOverrides, RuntimeConfig, TrustProxy };
