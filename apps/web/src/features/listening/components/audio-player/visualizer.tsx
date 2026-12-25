import { Box } from "@chakra-ui/react";
import { lazy, Suspense } from "react";
import type { VisualizerCanvasProps } from "./visualizer-canvas";

const VisualizerCanvas = lazy(() =>
    import("./visualizer-canvas").then((module) => ({
        default: module.VisualizerCanvas,
    }))
);

function Visualizer(props: VisualizerCanvasProps) {
    const { isPlaying } = props;

    return (
        <Suspense fallback={<Box height="100px" width="100%" />}>
            <VisualizerCanvas isPlaying={isPlaying} />
        </Suspense>
    );
}

export { Visualizer };
