import type { PropsWithChildren } from "react";
import { Box, Portal, Tooltip as ChakraTooltip } from "@chakra-ui/react";

type TooltipProps = PropsWithChildren<{
    disabled?: boolean;
    text: string;
    visibilityDelayInMs?: number;
}>;

function Tooltip(props: TooltipProps) {
    const {
        children,
        disabled = false,
        text,
        visibilityDelayInMs = 150,
    } = props;

    if (disabled) {
        return children;
    }

    return (
        <ChakraTooltip.Root closeDelay={0} openDelay={visibilityDelayInMs}>
            <ChakraTooltip.Trigger asChild={true}>
                <Box as="span" display="inline-block" tabIndex={0}>
                    {children}
                </Box>
            </ChakraTooltip.Trigger>
            <Portal>
                <ChakraTooltip.Positioner>
                    <ChakraTooltip.Content
                        bg="ink"
                        borderRadius="0"
                        color="paper"
                        fontSize="11px"
                        px="2"
                        py="1">
                        <ChakraTooltip.Arrow>
                            <ChakraTooltip.ArrowTip />
                        </ChakraTooltip.Arrow>
                        {text}
                    </ChakraTooltip.Content>
                </ChakraTooltip.Positioner>
            </Portal>
        </ChakraTooltip.Root>
    );
}

export { Tooltip };
