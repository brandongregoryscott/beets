import type { Sample } from "@beets/common";
import { ApiRoutes, SampleDocument } from "@beets/common";
import { Request } from "./request";

class SamplesService {
    static async list(signal?: AbortSignal): Promise<Sample[]> {
        const input = await Request.get({ path: ApiRoutes.Samples, signal });

        if (!Array.isArray(input)) {
            throw new Error("Invalid samples response");
        }

        return input.map((sample) => SampleDocument.parse(sample));
    }
}

export { SamplesService };
