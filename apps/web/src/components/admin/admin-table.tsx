import type { PropsWithChildren } from "react";
import { Box, Card } from "@chakra-ui/react";

type AdminTableProps = PropsWithChildren<{ label: string }>;

function AdminTable(props: AdminTableProps) {
    const { children, label } = props;

    return (
        <Card.Root minWidth="0" padding={0}>
            <Box overflowX="auto">
                <Box
                    aria-label={label}
                    as="table"
                    borderCollapse="collapse"
                    css={{
                        "& td": {
                            borderBottom: "1px solid #e0e0e0",
                            padding: "4px 8px",
                        },
                        "& th": {
                            borderBottom: "2px solid {colors.ink}",
                            fontSize: "10px",
                            letterSpacing: "0.08em",
                            padding: "4px 8px",
                            textAlign: "left",
                            textTransform: "uppercase",
                            whiteSpace: "nowrap",
                        },
                    }}
                    fontSize="12px"
                    width="100%">
                    {children}
                </Box>
            </Box>
        </Card.Root>
    );
}

export { AdminTable };
