import { memo } from "react";
import { StepGrid } from "./step-grid";

type SongSampleStepsProps = {
    availableSteps: number;
    onToggle: (sampleId: string, step: number) => void;
    pattern: string;
    sampleId: string;
};

const SongSampleSteps = memo(function SongSampleSteps(
    props: SongSampleStepsProps
) {
    const { availableSteps, onToggle, pattern, sampleId } = props;

    return (
        <StepGrid
            availableSteps={availableSteps}
            hideLabels={true}
            onToggle={onToggle}
            tracks={{ [sampleId]: pattern }}
        />
    );
});

export { SongSampleSteps };
