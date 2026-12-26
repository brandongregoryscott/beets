import type { PropsWithChildren } from "react";
import { Box } from "@chakra-ui/react";

type ListenerLayoutProps = PropsWithChildren;

function ListenerLayout(props: ListenerLayoutProps) {
    const { children } = props;

    return (
        <Box
            alignItems="center"
            display="flex"
            flexDirection="column"
            height="100%"
            justifyContent="center"
            padding={{ base: "0 1.5rem", sm: "0" }}
            width="100%">
            {children}
        </Box>
    );
}

export { ListenerLayout };
