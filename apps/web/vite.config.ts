import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";
import { lazyAudio } from "./vite/lazy-audio.ts";

const config = defineConfig(({ mode }) => {
    const env = loadEnv(mode, import.meta.dirname, "WEB_");

    return {
        build: {
            sourcemap: true,
        },
        plugins: [
            tanstackRouter({
                autoCodeSplitting: true,
                generatedRouteTree: "./src/generated/route-tree.ts",
                // Ignore route-local support directories and colocated tests.
                // TanStack applies this pattern to each entry name, so anchor the
                // directory match to avoid excluding a route named `components.tsx`.
                routeFileIgnorePattern:
                    "^(?:components|hooks|utilities)$|\\.test\\.",
                routesDirectory: "./src/routes",
            }),
            react(),
            lazyAudio(),
        ],
        resolve: {
            alias: {
                "@": resolve(import.meta.dirname, "./src"),
            },
        },
        server: {
            port: Number(env.WEB_PORT ?? 5656),
            strictPort: true,
        },
    };
});

export { config as default };
