import type { OnModuleDestroy } from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";
import type Result from "true-myth/result";
import { Values } from "@beets/common";
import ipaddr from "ipaddr.js";
import { err, ok } from "true-myth/result";
import type { FeedbackOverrides } from "../config/api-config.js";

type FeedbackPolicy = { maxRequests: number; windowSeconds: number };

type PolicyError = { kind: "invalid-feedback-policy" };

type Window = { remaining: number; resetAt: number };

/** Per-client fixed window. */
class FeedbackLimiter implements OnModuleDestroy {
    handle = (
        request: Request,
        response: Response,
        next: NextFunction
    ): void => {
        const ip = request.ip ?? request.socket.remoteAddress;

        if (ip == null || !ipaddr.isValid(ip)) {
            response.status(400).json({ error: "invalid client address" });

            return;
        }

        const key = ipaddr.process(ip).toString();
        const now = this.now();
        let window = this.#clients.get(key);

        if (window == null || window.resetAt <= now) {
            window = {
                remaining: this.policy.maxRequests,
                resetAt: now + this.policy.windowSeconds * 1000,
            };
            this.#clients.set(key, window);
        }

        if (this.#cleanup == null) {
            this.#cleanup = setInterval(() => {
                for (const [client, current] of this.#clients) {
                    if (current.resetAt <= this.now()) {
                        this.#clients.delete(client);
                    }
                }
            }, 60_000);
            this.#cleanup.unref();
        }

        if (window.remaining === 0) {
            response.set(
                "Retry-After",
                String(Math.max(1, Math.ceil((window.resetAt - now) / 1000)))
            );
            response.status(429).json({ error: "too many requests" });

            return;
        }

        window.remaining--;
        next();
    };

    #cleanup: ReturnType<typeof setInterval> | undefined;

    #clients = new Map<string, Window>();

    constructor(
        readonly policy: FeedbackPolicy,
        readonly now = () => Date.now()
    ) {}

    /** Reads the saved PocketBase limit, then applies explicit overrides. */
    static policyFromSettings(
        settings: Record<string, unknown>,
        overrides: FeedbackOverrides
    ): Result<FeedbackPolicy, PolicyError> {
        const labels = [
            "POST /song-stats/",
            "/song-stats/",
            "POST /track-stats/",
            "/track-stats/",
            "POST /api/track-stats/",
            "/api/track-stats/",
        ];
        let policy: FeedbackPolicy = { maxRequests: 2, windowSeconds: 60 };
        const limits = settings.rateLimits;

        if (Values.isRecord(limits) && Array.isArray(limits.rules)) {
            // Prefer the current label. Older labels are adopted once on boot;
            // Node never mutates PocketBase settings or disables its own limit.
            const rules = limits.rules.filter(Values.isRecord);
            const rule = labels
                .flatMap((label) =>
                    rules.filter(
                        (item) =>
                            item.label === label &&
                            (item.audience === "" || item.audience === "@guest")
                    )
                )
                .at(0);

            if (rule != null) {
                const { duration, maxRequests } = rule;

                if (
                    !Values.isPositiveInteger(maxRequests) ||
                    !Values.isPositiveInteger(duration) ||
                    duration > Number.MAX_SAFE_INTEGER / 1000
                ) {
                    return err({ kind: "invalid-feedback-policy" });
                }

                policy = { maxRequests, windowSeconds: duration };
            }
        }

        return ok({ ...policy, ...overrides });
    }

    onModuleDestroy(): void {
        clearInterval(this.#cleanup);
        this.#cleanup = undefined;
        this.#clients.clear();
    }
}

export { FeedbackLimiter };
export type { FeedbackPolicy, PolicyError };
