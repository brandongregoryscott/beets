import { Box } from "@chakra-ui/react";

type DebugPanelNoteCellProps = {
    children: React.ReactNode;
};

function DebugPanelNoteCell(props: DebugPanelNoteCellProps) {
    const { children } = props;

    return (
        <Box as="td" borderBottom="1px solid #ddd" padding="2px 4px">
            {children}
        </Box>
    );
}

export { DebugPanelNoteCell };
