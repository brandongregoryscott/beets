import type { PropsWithChildren, ReactNode } from "react";
import { Flex, Heading, Stack, Text } from "@chakra-ui/react";

type AdminLayoutProps = PropsWithChildren<{
    actions?: ReactNode;
    backLink?: ReactNode;
    description: string;
    title: string;
}>;

function AdminLayout(props: AdminLayoutProps) {
    const { actions, backLink, children, description, title } = props;

    return (
        <Stack gap="6" minWidth="0">
            <Stack as="header" gap="2">
                <Flex
                    alignItems="center"
                    flexWrap="wrap"
                    gap="3"
                    justifyContent="space-between">
                    <Flex alignItems="center" flexWrap="wrap" gap="3">
                        {backLink}
                        <Heading as="h1" size="2xl">
                            {title}
                        </Heading>
                    </Flex>
                    {actions}
                </Flex>
                <Text color="muted" maxWidth="75ch">
                    {description}
                </Text>
            </Stack>
            {children}
        </Stack>
    );
}

export { AdminLayout };
