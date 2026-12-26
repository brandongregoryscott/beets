import { Button, Box, Flex, Stack } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";

type SampleOverrideCopyProps = { snippet: string };

const COPY_FEEDBACK_DURATION_MS = 2000;

/** Changing the override replaces its pending work, feedback and timer. */
function SampleOverrideCopy(props: SampleOverrideCopyProps) {
    const { snippet } = props;

    const [copied, setCopied] = useState(false);
    const [error, setError] = useState<string>();
    const request = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(
        () => () => {
            request.current += 1;
            clearTimeout(timer.current);
        },
        []
    );

    const handleCopy = async () => {
        const version = ++request.current;

        clearTimeout(timer.current);
        setCopied(false);
        setError(undefined);

        try {
            await navigator.clipboard.writeText(snippet);

            if (request.current !== version) {
                return;
            }

            setCopied(true);
            timer.current = setTimeout(
                () => setCopied(false),
                COPY_FEEDBACK_DURATION_MS
            );
        } catch (failure) {
            if (request.current === version) {
                setError(
                    failure instanceof Error ? failure.message : String(failure)
                );
            }
        }
    };

    function handleCopyClick() {
        void handleCopy();
    }

    return (
        <Stack gap={2}>
            {error != null && <Box role="alert">{error}</Box>}
            <Flex alignItems="center" flexWrap="wrap" gap={2}>
                <Box color="#808080" fontSize="11px">
                    Paste into packages/scripts/config/overrides.json, then
                    re-run prep. Use a new sample name when uploading
                    replacement audio.
                </Box>
                <Button
                    fontSize="11px"
                    onClick={handleCopyClick}
                    padding="2px 8px">
                    {copied ? "copied" : "copy"}
                </Button>
            </Flex>
            <Box
                as="pre"
                backgroundColor="#f2f2f0"
                border="2px solid black"
                fontSize="11px"
                overflowX="auto"
                padding="8px">
                {snippet}
            </Box>
        </Stack>
    );
}

export { SampleOverrideCopy };
