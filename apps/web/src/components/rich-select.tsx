import { Portal, Select, createListCollection } from "@chakra-ui/react";
import { isEmpty } from "lodash-es";

type RichSelectProps = {
    ariaLabel: string;
    disabled?: boolean;
    items: { label: string; value: string }[];
    onSelect: (value: string) => void;
    placeholder?: string;
    size?: "lg" | "md" | "sm" | "xs";
    value: string;
};

/** A non-searchable, single-value select using the shared Select recipe. */
function RichSelect(props: RichSelectProps) {
    const {
        ariaLabel,
        disabled,
        items,
        onSelect,
        placeholder,
        size = "md",
        value,
    } = props;

    const collection = createListCollection({ items });

    function handleValueChange(details: Select.ValueChangeDetails) {
        const { value: next } = details;

        return onSelect(next[0] ?? "");
    }

    return (
        <Select.Root
            collection={collection}
            disabled={disabled}
            onValueChange={handleValueChange}
            positioning={{ sameWidth: true }}
            size={size}
            value={isEmpty(value) ? [] : [value]}>
            <Select.HiddenSelect />
            <Select.Control>
                <Select.Trigger aria-label={ariaLabel}>
                    <Select.ValueText placeholder={placeholder} />
                </Select.Trigger>
                <Select.IndicatorGroup>
                    <Select.Indicator />
                </Select.IndicatorGroup>
            </Select.Control>
            <Portal>
                <Select.Positioner>
                    <Select.Content>
                        {collection.items.map((item) => (
                            <Select.Item item={item} key={item.value}>
                                <Select.ItemText overflowWrap="anywhere">
                                    {item.label}
                                </Select.ItemText>
                                <Select.ItemIndicator />
                            </Select.Item>
                        ))}
                    </Select.Content>
                </Select.Positioner>
            </Portal>
        </Select.Root>
    );
}

export { RichSelect };
