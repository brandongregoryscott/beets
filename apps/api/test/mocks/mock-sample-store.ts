import { SampleFactory } from "@beets/common/testing";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { ISampleStore } from "../../src/samples/sample-store.js";

class MockSampleStore implements ISampleStore {
    getAudioUrl = vi
        .fn<ISampleStore["getAudioUrl"]>()
        .mockImplementation((id) => Task.resolve(`/samples/${id}/audio`));

    getDurations = vi
        .fn<ISampleStore["getDurations"]>()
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

    getMany = vi.fn<ISampleStore["getMany"]>().mockImplementation((ids) => {
        const sample = SampleFactory.build();

        return Task.resolve(
            new Map(ids.includes(sample.id) ? [[sample.id, sample]] : [])
        );
    });

    list = vi
        .fn<ISampleStore["list"]>()
        .mockImplementation(() => Task.resolve([SampleFactory.build()]));
}

export { MockSampleStore };
