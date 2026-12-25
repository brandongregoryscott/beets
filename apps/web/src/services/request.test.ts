import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "@/config";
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
            method: "DELETE",
            request: (body: unknown) =>
                Request.delete({ body, path: "/resource" }),
        },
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
});
