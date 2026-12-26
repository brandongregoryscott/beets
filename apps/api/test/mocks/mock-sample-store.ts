import { SampleFactory } from "@beets/common/testing";
import PocketBase from "pocketbase";
import Task from "true-myth/task";
import { vi } from "vitest";
import { SampleStore } from "../../src/samples/sample-store.js";

class MockSampleStore extends SampleStore {
    override getAudioUrl = vi
        .fn<SampleStore["getAudioUrl"]>()
        .mockImplementation((id) => Task.resolve(`/samples/${id}/audio`));

    override getDurations = vi
        .fn<SampleStore["getDurations"]>()
        .mockImplementation((ids) => {
            const sample = SampleFactory.build();

            return Task.resolve(
                new Map(
                    ids.includes(sample.id)
                        ? [[sample.id, sample.metadata.duration]]
                        : []
                )
            );
        });

    override getMany = vi
        .fn<SampleStore["getMany"]>()
        .mockImplementation((ids) => {
            const sample = SampleFactory.build();

            return Task.resolve(
                new Map(ids.includes(sample.id) ? [[sample.id, sample]] : [])
            );
        });

    override list = vi
        .fn<SampleStore["list"]>()
        .mockImplementation(() => Task.resolve([SampleFactory.build()]));

    constructor() {
        super(new PocketBase());
    }
}

export { MockSampleStore };
