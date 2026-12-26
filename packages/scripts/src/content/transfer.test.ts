import { describe, expect, it } from "vitest";
import { ContentBundleFactory } from "../test/factories/index.ts";
import { Transfer } from "./transfer.ts";

describe("Transfer", () => {
    describe(".planImport", () => {
        it("preflights sample name collisions against different destination IDs", () => {
            const bundle = ContentBundleFactory.build();
            const target = {
                playlists: [],
                samples: [
                    {
                        ...bundle.samples[0],
                        collectionId: "samples",
                        collectionName: "samples",
                        id: "sample000000002",
                    },
                ],
                songs: [],
                stations: [],
            };

            expect(() => Transfer.planImport(bundle, target)).toThrow(
                /different destination ID/
            );
        });
    });
});
