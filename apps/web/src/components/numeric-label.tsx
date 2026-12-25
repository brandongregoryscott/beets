import type { PropsWithChildren } from "react";
import { Text } from "@chakra-ui/react";

type NumericLabelProps = PropsWithChildren;

function NumericLabel(props: NumericLabelProps) {
    const { children } = props;

    return (
        <Text
            as="span"
            color="#444"
            fontSize="12px"
            fontVariantNumeric="tabular-nums">
            {children}
        </Text>
    );
}

export { NumericLabel };
