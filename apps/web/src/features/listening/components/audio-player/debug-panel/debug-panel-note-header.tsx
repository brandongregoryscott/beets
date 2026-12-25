import { Box } from "@chakra-ui/react";

type DebugPanelNoteHeaderProps = {
    children: React.ReactNode;
};

function DebugPanelNoteHeader(props: DebugPanelNoteHeaderProps) {
    const { children } = props;

    return (
        <Box
            as="th"
            borderBottom="2px solid black"
            padding="2px 4px"
            textAlign="left">
            {children}
        </Box>
    );
}

export { DebugPanelNoteHeader };
