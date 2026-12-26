import type { Sample } from "@beets/common";
import Task from "true-myth/task";
import { vi } from "vitest";
import { SampleService } from "../../src/samples/sample-service.js";
import { MockSampleStore } from "./mock-sample-store.js";

class MockSampleService extends SampleService {
    override getAudioUrl = vi.fn<SampleService["getAudioUrl"]>();

    override list = vi
        .fn<SampleService["list"]>()
        .mockImplementation(() => Task.resolve<Sample[]>([]));

    constructor() {
        super(new MockSampleStore());
    }
}

export { MockSampleService };
