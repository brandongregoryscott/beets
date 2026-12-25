import type { ComposeOptions } from "../composition/sample-composition.ts";
import { SampleComposition } from "../composition/sample-composition.ts";

type PreviewOptions = {
    bpm?: number;
    mainLength?: number;
} & Pick<ComposeOptions, "context" | "library" | "station">;

class ProductionPreview {
    /** Exercise descriptions through the real composition pass in preview tests. */
    static compose(options: PreviewOptions) {
        return SampleComposition.compose({
            ...options,
            bpm: options.bpm ?? options.station.bpm,
            startMeasure: 0,
            totalMeasures: options.mainLength ?? 8,
        }).preview;
    }
}

export { ProductionPreview };
