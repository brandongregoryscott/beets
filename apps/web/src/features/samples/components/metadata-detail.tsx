import { Box, Stack } from "@chakra-ui/react";

type MetadataDetailProps = {
    label: string;
    value: string;
};

function MetadataDetail(props: MetadataDetailProps) {
    const { label, value } = props;

    return (
        <Stack gap={0}>
            <Box
                color="#808080"
                fontSize="10px"
                letterSpacing="0.08em"
                textTransform="uppercase">
                {label}
            </Box>
            <Box fontSize="13px">{value}</Box>
        </Stack>
    );
}

export { MetadataDetail };
