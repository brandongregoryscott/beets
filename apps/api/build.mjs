import { build } from "esbuild";

/** Bundles every dependency, so the image needs only Node and this file. */
await build({
    // CommonJS dependencies call require(), which ES modules do not define.
    banner: {
        js: 'import { createRequire as bannerRequire } from "node:module"; const require = bannerRequire(import.meta.url);',
    },
    bundle: true,
    entryPoints: ["src/server.ts"],
    // Optional Nest integrations that this API does not install.
    external: [
        "@nestjs/microservices",
        "@nestjs/websockets",
        "class-transformer",
        "class-validator",
    ],
    format: "esm",
    // Nest and error logs identify classes by name.
    keepNames: true,
    outdir: "dist",
    platform: "node",
    target: "node26",
});
