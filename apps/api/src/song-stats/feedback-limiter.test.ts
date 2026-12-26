import type { NextFunction, Request, Response } from "express";
import { describe, afterEach, expect, it, vi } from "vitest";
import { FeedbackLimiter } from "./feedback-limiter.js";

describe("FeedbackLimiter", () => {
    describe("handle", () => {
        afterEach(() => vi.useRealTimers());

        it("shares allowance across actions, normalizes IP addresses and resets fixed windows", () => {
            vi.useFakeTimers();

            let now = 1_000_000;
            const limiter = new FeedbackLimiter(
                { maxRequests: 2, windowSeconds: 60 },
                () => now
            );
            const next = vi.fn() as NextFunction;
            const response = { json: vi.fn(), set: vi.fn(), status: vi.fn() };

            response.status.mockReturnValue(response);
            response.set.mockReturnValue(response);

            const hit = (ip: string) =>
                limiter.handle(
                    { ip } as Request,
                    response as unknown as Response,
                    next
                );

            hit("2001:db8::1");
            hit("2001:0db8:0:0:0:0:0:1");
            hit("2001:db8::1");
            expect(next).toHaveBeenCalledTimes(2);
            expect(response.status).toHaveBeenCalledWith(429);
            expect(response.set).toHaveBeenCalledWith("Retry-After", "60");
            hit("192.0.2.1");
            hit("::ffff:192.0.2.1");
            hit("192.0.2.1");
            expect(next).toHaveBeenCalledTimes(4);
            now += 60_000;
            hit("2001:db8::1");
            expect(next).toHaveBeenCalledTimes(5);
            limiter.onModuleDestroy();
            expect(vi.getTimerCount()).toBe(0);
        });
    });

    describe("policyFromSettings", () => {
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
                            {
                                audience: "",
                                duration: 123,
                                label,
                                maxRequests: 7,
                            },
                        ],
                    },
                };

                const result = FeedbackLimiter.policyFromSettings(settings, {
                    maxRequests: 3,
                });

                expect(result.isOk && result.value).toEqual({
                    maxRequests: 3,
                    windowSeconds: 123,
                });
            }
        );

        it("ignores authenticated-only rules, defaults missing rules and rejects malformed saved limits", () => {
            const ignored = FeedbackLimiter.policyFromSettings(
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
            const invalid = FeedbackLimiter.policyFromSettings(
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
});
