import type { Plugin } from "vite";
import { isEmpty } from "lodash-es";

/** Fail builds that pull playback or production into the initial import graph. */
function lazyAudio(): Plugin {
    return {
        apply: "build",
        generateBundle(_options, bundle) {
            for (const entry of Object.values(bundle)) {
                if (entry.type !== "chunk") {
                    continue;
                }

                for (const id of Object.keys(entry.modules)) {
                    if (
                        /\/(?:src|dist)\/composition\/(producer|seed-generator|sample-composition|drum-generator|chop-generator)\.[tj]s$/.test(
                            id
                        )
                    ) {
                        this.error(
                            `Offline generation included in browser bundle: ${id}`
                        );
                    }
                }
            }

            const pending = Object.values(bundle)
                .filter((entry) => entry.type === "chunk" && entry.isEntry)
                .map((entry) => entry.fileName);

            const visited = new Set<string>();

            while (!isEmpty(pending)) {
                const fileName = pending.pop();

                if (fileName == null || visited.has(fileName)) {
                    continue;
                }

                visited.add(fileName);

                const chunk = bundle[fileName];

                if (chunk == null || chunk.type !== "chunk") {
                    continue;
                }

                for (const moduleId of Object.keys(chunk.modules)) {
                    const path = moduleId.replaceAll("\\", "/");

                    if (
                        path.includes("/node_modules/tone/") ||
                        path.endsWith("/src/composition/producer.ts")
                    ) {
                        this.error(
                            `Initial bundle includes ${moduleId}. Keep audio and production behind dynamic imports.`
                        );
                    }
                }

                pending.push(...chunk.imports);
            }
        },
        name: "beets-lazy-audio",
    };
}

export { lazyAudio };
