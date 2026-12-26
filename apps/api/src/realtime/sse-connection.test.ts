import type { Response } from "express";
import { EventEmitter } from "node:events";
import { describe, afterEach, expect, it, vi } from "vitest";
import { SseConnection } from "./sse-connection.js";

class TestResponse extends EventEmitter {
    callbacks: ((error?: Error) => void)[] = [];

    destroy = vi.fn();

    set = vi.fn();

    writes: string[] = [];

    write(frame: string, callback: (error?: Error) => void): boolean {
        this.writes.push(frame);
        this.callbacks.push(callback);

        return false;
    }
}

describe("SseConnection", () => {
    afterEach(() => vi.useRealTimers());

    it("replaces pending updates under backpressure and releases a stalled writer", () => {
        vi.useFakeTimers();

        const response = new TestResponse();
        const connection = new SseConnection(response as unknown as Response);
        const cleanup = vi.fn();

        connection.onClose(cleanup);

        connection.send("listeners", { count: 1 });

        for (let count = 2; count <= 10_000; count++) {
            connection.send("listeners", { count });
        }

        expect(response.writes).toHaveLength(1);
        response.callbacks.shift()?.();
        expect(response.writes).toHaveLength(2);
        expect(response.writes[1]).toContain('data: {"count":10000}');
        vi.advanceTimersByTime(10_000);
        connection.close();
        connection.send("listeners", { count: 0 });

        expect(cleanup).toHaveBeenCalledTimes(1);
        expect(response.destroy).toHaveBeenCalledTimes(1);
        expect(response.writes).toHaveLength(2);
        expect(vi.getTimerCount()).toBe(0);
        response.emit("error", new Error("late socket error"));
        response.callbacks.shift()?.(); // Late write callback cannot revive a socket.

        const lateCleanup = vi.fn();

        connection.onClose(lateCleanup);
        expect(lateCleanup).toHaveBeenCalledOnce();
    });

    it("writes heartbeat comments and cleans up emitted socket errors", () => {
        vi.useFakeTimers();

        const response = new TestResponse();

        new SseConnection(response as unknown as Response);

        vi.advanceTimersByTime(15_000);

        expect(response.writes).toEqual([": heartbeat\n\n"]);
        response.emit("error", new Error("socket failed"));
        expect(response.destroy).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
    });

    it("cleans up synchronous write failures and asynchronous write errors", () => {
        vi.useFakeTimers();

        for (const synchronous of [true, false]) {
            const response = new TestResponse();

            if (synchronous) {
                vi.spyOn(response, "write").mockImplementation(() => {
                    throw new Error("closed socket");
                });
            }

            const connection = new SseConnection(
                response as unknown as Response
            );
            const cleanup = vi.fn();

            connection.onClose(cleanup);

            connection.send("song-stats", { songId: "track" });
            response.callbacks.shift()?.(new Error("write failed"));

            expect(cleanup).toHaveBeenCalledOnce();
            expect(vi.getTimerCount()).toBe(0);
        }
    });
});
