import type { Sample } from "@beets/common";
import Task from "true-myth/task";
import { vi } from "vitest";
import type { ISampleService } from "../../src/samples/sample-service.js";

class MockSampleService implements ISampleService {
    getAudioUrl = vi.fn<ISampleService["getAudioUrl"]>();

    list = vi
        .fn<ISampleService["list"]>()
        .mockImplementation(() => Task.resolve<Sample[]>([]));
}

export { MockSampleService };
