import { describe, expect, it } from "vitest";
import { ApiRoutes } from "../src/api-routes.js";
import { PreparedSampleFactory, SampleFactory } from "../src/testing/index.js";

describe("SampleFactory", () => {
    it("shares sample metadata defaults and uses the overridden Sample ID for its route", () => {
        const id = "sample000000002";
        const tags = ["dry"];
        const sample = SampleFactory.build({
            id,
            metadata: { duration: 1, tags },
        });

        expect(sample.audioUrl).toBe(ApiRoutes.sampleAudio(id));
        expect(sample.metadata).toMatchObject({
            duration: 1,
            role: "kick",
            tags: ["dry"],
            type: PreparedSampleFactory.build().type,
        });
        sample.metadata.tags.push("edited");
        expect(tags).toEqual(["dry"]);
        expect(SampleFactory.build().metadata.tags).toEqual([]);
    });
});
