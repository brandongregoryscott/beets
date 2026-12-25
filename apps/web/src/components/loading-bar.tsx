import { Progress } from "@chakra-ui/react";

function LoadingBar() {
    return (
        <Progress.Root aria-label="Loading audio" value={null}>
            <Progress.Track>
                <Progress.Range />
            </Progress.Track>
        </Progress.Root>
    );
}

export { LoadingBar };
