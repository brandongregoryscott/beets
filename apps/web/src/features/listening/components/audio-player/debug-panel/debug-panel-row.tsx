import { Box, Flex } from "@chakra-ui/react";

type DebugPanelRowProps = {
    label: string;
    value: number | string;
};

function DebugPanelRow(props: DebugPanelRowProps) {
    const { label, value } = props;

    return (
        <Flex gap={2}>
            <Box as="span" color="#666" flexShrink={0} minWidth="80px">
                {label}
            </Box>
            <Box as="span" wordBreak="break-all">
                {value}
            </Box>
        </Flex>
    );
}

export { DebugPanelRow };
