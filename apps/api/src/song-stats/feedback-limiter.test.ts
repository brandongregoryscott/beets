import type { NextFunction, Request, Response } from "express";
import { describe, afterEach, expect, it, vi } from "vitest";
import { FeedbackLimiter } from "./feedback-limiter.js";

describe("FeedbackLimiter", () => {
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
