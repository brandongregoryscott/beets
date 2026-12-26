// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "@/config";
import { FakeEventSource } from "@/test/fake-event-source";
import { Request } from "./request";

describe("Request", () => {
    const fetchRequest = vi.fn<typeof fetch>();
    const apiUrl = config.API_URL;

    beforeEach(() => {
        fetchRequest.mockReset();
        vi.stubGlobal("fetch", fetchRequest);
        config.API_URL = "";
    });

    afterEach(() => {
        config.API_URL = apiUrl;
        vi.unstubAllGlobals();
    });

    it("uses the configured origin and forwards the abort signal", async () => {
        config.API_URL = "https://api.example.com";

        const { signal } = new AbortController();

        fetchRequest.mockResolvedValueOnce(Response.json({ result: "ok" }));

        await expect(Request.get({ path: "/songs", signal })).resolves.toEqual({
            result: "ok",
        });
        expect(fetchRequest).toHaveBeenCalledWith(
            "https://api.example.com/songs",
            { method: "GET", signal }
        );
    });

    it.each([
        {
            body: { id: "one" },
            method: "POST",
            request: (body: unknown) =>
                Request.post({ body, path: "/resource" }),
        },
        {
            body: { id: "one" },
            method: "PUT",
            request: (body: unknown) =>
                Request.put({ body, path: "/resource" }),
        },
    ] as const)(
        "sends a JSON $method request",
        async ({ body, method, request }) => {
            fetchRequest.mockResolvedValueOnce(Response.json({ saved: true }));

            await expect(request(body)).resolves.toEqual({ saved: true });
            expect(fetchRequest).toHaveBeenCalledWith("/resource", {
                body: JSON.stringify(body),
                headers: { "Content-Type": "application/json" },
                method,
                signal: undefined,
            });
        }
    );

    it("adds a bearer token when provided", async () => {
        fetchRequest.mockResolvedValueOnce(Response.json({ saved: true }));

        await Request.put({
            body: { id: "one" },
            path: "/resource",
            token: "write-token",
        });

        expect(fetchRequest).toHaveBeenCalledWith("/resource", {
            body: JSON.stringify({ id: "one" }),
            headers: {
                Authorization: "Bearer write-token",
                "Content-Type": "application/json",
            },
            method: "PUT",
            signal: undefined,
        });
    });

    it("rejects with the API error shape from a JSON error response", async () => {
        fetchRequest.mockResolvedValueOnce(
            Response.json(
                { error: { message: "Not found", name: "ERROR_NOT_FOUND" } },
                { status: 404 }
            )
        );

        await expect(Request.get({ path: "/missing" })).rejects.toMatchObject({
            message: "Not found",
            name: "ERROR_NOT_FOUND",
        });
    });

    it("uses a status fallback for a non-JSON error response", async () => {
        fetchRequest.mockResolvedValueOnce(
            new Response("Unavailable", { status: 503 })
        );

        await expect(Request.get({ path: "/offline" })).rejects.toMatchObject({
            message: "Request failed (503)",
            name: "ERROR_UNHANDLED",
        });
    });

    it("rejects invalid JSON from a successful response", async () => {
        fetchRequest.mockResolvedValueOnce(
            new Response("Not JSON", { status: 200 })
        );

        await expect(Request.get({ path: "/resource" })).rejects.toThrow(
            SyntaxError
        );
    });

    describe("subscribe", () => {
        beforeEach(() => {
            FakeEventSource.instances = [];
            vi.stubGlobal("EventSource", FakeEventSource);
        });

        afterEach(() => vi.unstubAllGlobals());

        it("delivers named events and tolerates malformed messages", () => {
            const receive = vi.fn();
            const stop = Request.subscribe({
                event: "listeners",
                onData: receive,
                path: "/api/events",
            });
            const [source] = FakeEventSource.instances;

            source.emit("listeners", "invalid json");
            source.emit("listeners", '{"count":2}');
            expect(receive).toHaveBeenCalledExactlyOnceWith({ count: 2 });
            stop();
        });

        it("closes subscriptions and ignores callbacks queued before cleanup", () => {
            const receive = vi.fn();
            const stop = Request.subscribe({
                event: "listeners",
                onData: receive,
                path: "/api/events",
            });
            const [source] = FakeEventSource.instances;
            const queued = source.handlers.get("listeners");

            stop();
            queued?.({ data: '{"count":3}' } as MessageEvent<string>);
            expect(source.close).toHaveBeenCalledOnce();
            expect(source.handlers.size).toBe(0);
            expect(receive).not.toHaveBeenCalled();
        });

        it("disconnects while the page is hidden and reconnects when it returns", () => {
            const receive = vi.fn();
            const stop = Request.subscribe({
                event: "listeners",
                onData: receive,
                path: "/api/events",
            });

            // The first load also fires pageshow, which must not connect twice.
            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(1);

            window.dispatchEvent(new Event("pagehide"));
            expect(FakeEventSource.instances[0].close).toHaveBeenCalledOnce();

            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(2);
            FakeEventSource.instances[1].emit("listeners", '{"count":2}');
            expect(receive).toHaveBeenCalledExactlyOnceWith({ count: 2 });

            stop();
            expect(FakeEventSource.instances[1].close).toHaveBeenCalledOnce();
            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(2);
        });
    });
});
