import { Box } from "@chakra-ui/react";

type SampleTableCellProps = {
    children: React.ReactNode;
    flag?: boolean;
};

function SampleTableCell(props: SampleTableCellProps) {
    const { children, flag = false } = props;

    return (
        <Box
            as="td"
            backgroundColor={flag ? "#fff3cd" : undefined}
            whiteSpace="nowrap">
            {children}
        </Box>
    );
}

export { SampleTableCell };
