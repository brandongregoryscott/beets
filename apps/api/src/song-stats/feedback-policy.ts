import type Result from "true-myth/result";
import { isNumber } from "lodash-es";
import { err, ok } from "true-myth/result";
import type { FeedbackOverrides } from "../config/api-config.js";

type FeedbackPolicy = { maxRequests: number; windowSeconds: number };

type PolicyError = { kind: "invalid-feedback-policy" };

class FeedbackPolicies {
    static fromSettings(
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

        if (
            limits != null &&
            typeof limits === "object" &&
            "rules" in limits &&
            Array.isArray(limits.rules)
        ) {
            // Prefer the current label. Older labels are adopted once on boot;
            // Node never mutates PocketBase settings or disables its own limit.
            const rules = limits.rules as Record<string, unknown>[];
            const rule = labels
                .flatMap((label) =>
                    rules.filter(
                        (item) =>
                            item != null &&
                            typeof item === "object" &&
                            item.label === label &&
                            (item.audience === "" || item.audience === "@guest")
                    )
                )
                .at(0);

            if (rule != null) {
                const { duration, maxRequests } = rule;

                if (
                    !isNumber(maxRequests) ||
                    !Number.isSafeInteger(maxRequests) ||
                    maxRequests < 1 ||
                    !isNumber(duration) ||
                    !Number.isSafeInteger(duration) ||
                    duration < 1 ||
                    duration > Number.MAX_SAFE_INTEGER / 1000
                ) {
                    return err({ kind: "invalid-feedback-policy" });
                }

                policy = { maxRequests, windowSeconds: duration };
            }
        }

        return ok({ ...policy, ...overrides });
    }
}

export { FeedbackPolicies };
export type { FeedbackPolicy, PolicyError };
