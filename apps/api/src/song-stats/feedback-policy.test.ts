import { describe, expect, it } from "vitest";
import { FeedbackPolicies } from "./feedback-policy.js";

describe("FeedbackPolicies", () => {
    it.each([
        "POST /song-stats/",
        "/song-stats/",
        "POST /track-stats/",
        "/track-stats/",
        "POST /api/track-stats/",
        "/api/track-stats/",
    ])(
        "adopts the saved %s feedback policy and applies explicit overrides",
        (label) => {
            const settings = {
                rateLimits: {
                    rules: [
                        { audience: "", duration: 123, label, maxRequests: 7 },
                    ],
                },
            };

            const result = FeedbackPolicies.fromSettings(settings, {
                maxRequests: 3,
            });

            expect(result.isOk && result.value).toEqual({
                maxRequests: 3,
                windowSeconds: 123,
            });
        }
    );

    it("ignores authenticated-only rules, defaults missing rules and rejects malformed saved limits", () => {
        const ignored = FeedbackPolicies.fromSettings(
            {
                rateLimits: {
                    rules: [
                        {
                            audience: "@auth",
                            duration: 10,
                            label: "POST /track-stats/",
                            maxRequests: 5,
                        },
                    ],
                },
            },
            {}
        );
        const invalid = FeedbackPolicies.fromSettings(
            {
                rateLimits: {
                    rules: [
                        {
                            audience: "",
                            duration: 10,
                            label: "POST /track-stats/",
                            maxRequests: -1,
                        },
                    ],
                },
            },
            {}
        );

        expect(ignored.isOk && ignored.value).toEqual({
            maxRequests: 2,
            windowSeconds: 60,
        });
        expect(invalid.isErr && invalid.error.kind).toBe(
            "invalid-feedback-policy"
        );
    });
});
