import { describe, afterEach, expect, it, vi } from "vitest";
import { config } from "./config";

describe("config", () => {
    afterEach(() => vi.unstubAllEnvs());

    it.each([
        [true, "http://localhost:5657", true],
        [true, "http://127.0.0.1:5657", true],
        [true, "http://[::1]:5657", true],
        [true, "https://api.example.com", false],
        [true, "http://localhost.example.com", false],
        [true, "invalid", false],
        [false, "http://localhost:5657", false],
    ])(
        "uses token-free authoring only for local development (%s, %s)",
        (dev, url, enabled) => {
            vi.stubEnv("DEV", dev);

            // API_URL is read when config is loaded; preserve it after this assertion.
            const previous = config.API_URL;

            try {
                config.API_URL = url;
                expect(config.localAuthoring).toBe(enabled);
            } finally {
                config.API_URL = previous;
            }
        }
    );
});
