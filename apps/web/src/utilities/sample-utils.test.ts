import type { Sample } from "@beets/common";
import { SampleFactory } from "@beets/common/testing";
import { describe, expect, it } from "vitest";
import { SampleUtils } from "./sample-utils";

describe("SampleUtils", () => {
    describe(".isCompatibleRerollSample", () => {
        it("accepts a different drum with the same role and a usable offset", () => {
            const source = SampleFactory.build();
            const candidate = SampleFactory.build({
                id: "sample000000002",
                metadata: { duration: 0.2 },
            });

            expect(
                SampleUtils.isCompatibleRerollSample(source, candidate, 0.15)
            ).toBe(true);
            expect(
                SampleUtils.isCompatibleRerollSample(source, candidate, 0.2)
            ).toBe(false);
            expect(
                SampleUtils.isCompatibleRerollSample(source, source, 0)
            ).toBe(false);
        });

        it.each<Partial<Sample["metadata"]>>([
            { role: "snare" },
            { type: "loop" },
        ])(
            "rejects a drum replacement with different metadata %j",
            (metadata) => {
                const source = SampleFactory.build();
                const candidate = SampleFactory.build({
                    id: "sample000000002",
                    metadata,
                });

                expect(
                    SampleUtils.isCompatibleRerollSample(source, candidate, 0)
                ).toBe(false);
            }
        );

        it.each<Partial<Sample["metadata"]>>([
            { bars: 1 },
            { key: "D" },
            { mode: "major" },
            { pitch: "G" },
        ])(
            "requires matching musical metadata on melodic samples %j",
            (metadata) => {
                const source = SampleFactory.build({
                    metadata: {
                        bars: 2,
                        key: "C",
                        mode: "minor",
                        pitch: "C",
                        type: "loop",
                    },
                });

                delete source.metadata.role;

                const candidate = {
                    ...source,
                    id: "sample000000002",
                };

                expect(
                    SampleUtils.isCompatibleRerollSample(source, candidate, 0)
                ).toBe(true);
                expect(
                    SampleUtils.isCompatibleRerollSample(
                        source,
                        {
                            ...candidate,
                            metadata: { ...source.metadata, ...metadata },
                        },
                        0
                    )
                ).toBe(false);
            }
        );
    });
});
