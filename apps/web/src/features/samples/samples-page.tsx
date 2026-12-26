import type { PreparedSample } from "@beets/common";
import { Box } from "@chakra-ui/react";
import { isEmpty } from "lodash-es";
import { useState } from "react";
import { AdminLayout } from "@/components";
import { useAudition } from "@/hooks/use-audition";
import { SampleBrowser } from "./components/sample-browser";
import { SampleCorrectionEditor } from "./components/sample-correction-editor";
import { useSampleLibrary } from "./hooks/use-sample-library";

function SamplesPage() {
    const { error, isLoading, samples } = useSampleLibrary();
    const audition = useAudition();
    const [selected, setSelected] = useState<PreparedSample>();
    const handleToggle = audition.toggle;
    const handleDrone = audition.playAgainstDrone;
    const handlePlay = audition.play;
    const handleStop = audition.stop;
    const showSamples = error == null && !isLoading;
    const hasSamples = !isEmpty(samples);

    return (
        <AdminLayout
            description="Audition samples, review their metadata and make corrections."
            title="Sample library">
            {error != null && <Box role="alert">{error}</Box>}
            {error == null && audition.error != null && (
                <Box role="alert">{audition.error}</Box>
            )}
            {error == null && isLoading && <Box>Loading…</Box>}
            {showSamples && !hasSamples && (
                <Box>
                    No uploaded samples yet. Prepare fresh audio and run
                    upload:samples to add it.
                </Box>
            )}
            {showSamples && hasSamples && (
                <>
                    <SampleBrowser
                        loadingId={audition.loadingId}
                        onSelect={setSelected}
                        onToggle={handleToggle}
                        playingId={audition.playingId}
                        samples={samples}
                        selectedId={selected?.id}
                    />
                    {selected != null && (
                        <SampleCorrectionEditor
                            loadingId={audition.loadingId}
                            onDrone={handleDrone}
                            onPlay={handlePlay}
                            onStop={handleStop}
                            onToggle={handleToggle}
                            playingId={audition.playingId}
                            sample={selected}
                        />
                    )}
                </>
            )}
        </AdminLayout>
    );
}

export { SamplesPage };
