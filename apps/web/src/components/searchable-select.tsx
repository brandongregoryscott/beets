import {
    Combobox,
    Portal,
    createListCollection,
    useFilter,
} from "@chakra-ui/react";
import { isEmpty } from "lodash-es";
import { useMemo, useState } from "react";

type SearchableSelectProps = {
    ariaLabel: string;
    disabled?: boolean;
    items: SelectItem[];
    onSelect: (value: string) => void;
    placeholder: string;
    selectedLabel?: string;
    size?: "lg" | "md" | "sm" | "xs";
    value: string;
};

type SelectItem = { label: string; value: string };

/** Search labels while keeping record IDs as the selected values. */
function SearchableSelect(props: SearchableSelectProps) {
    const {
        ariaLabel,
        disabled,
        items,
        onSelect,
        placeholder,
        selectedLabel,
        size = "md",
        value,
    } = props;

    const [query, setQuery] = useState<string>();
    const filter = useFilter({ sensitivity: "base" });
    const collection = useMemo(
        () =>
            createListCollection({
                items:
                    query == null
                        ? items
                        : items.filter((item) =>
                              filter.contains(item.label, query)
                          ),
            }),
        [filter, items, query]
    );
    const selected = items.find((item) => item.value === value);

    function handleInputValueChange(
        parameter: Combobox.InputValueChangeDetails
    ) {
        const { inputValue, reason } = parameter;

        return setQuery(reason === "input-change" ? inputValue : undefined);
    }

    function handleOpenChange(parameter: Combobox.OpenChangeDetails) {
        const { open } = parameter;

        if (!open) {
            setQuery(undefined);
        }
    }

    function handleValueChange(parameter: Combobox.ValueChangeDetails) {
        const { value: next } = parameter;

        setQuery(undefined);

        if (next[0] != null) {
            onSelect(next[0]);
        }
    }

    function handleInputFocus(event: React.FocusEvent<HTMLInputElement>) {
        if (selectedLabel != null) {
            event.currentTarget.select();
        }
    }

    return (
        <Combobox.Root
            collection={collection}
            disabled={disabled}
            inputValue={query ?? selectedLabel ?? selected?.label ?? ""}
            onInputValueChange={handleInputValueChange}
            onOpenChange={handleOpenChange}
            onValueChange={handleValueChange}
            openOnClick={true}
            positioning={{ sameWidth: true }}
            size={size}
            value={isEmpty(value) ? [] : [value]}>
            <Combobox.Control>
                <Combobox.Input
                    aria-label={ariaLabel}
                    onFocus={handleInputFocus}
                    placeholder={placeholder}
                    title={selected?.label}
                />
                <Combobox.IndicatorGroup>
                    <Combobox.Trigger
                        aria-label={`Show ${ariaLabel.toLowerCase()} options`}
                    />
                </Combobox.IndicatorGroup>
            </Combobox.Control>
            <Portal>
                <Combobox.Positioner>
                    <Combobox.Content>
                        <Combobox.Context>
                            {(combobox) =>
                                combobox.open && (
                                    <>
                                        <Combobox.Empty>
                                            No matches found.
                                        </Combobox.Empty>
                                        {collection.items.map((item) => (
                                            <Combobox.Item
                                                item={item}
                                                key={item.value}>
                                                <Combobox.ItemText overflowWrap="anywhere">
                                                    {item.label}
                                                </Combobox.ItemText>
                                                <Combobox.ItemIndicator />
                                            </Combobox.Item>
                                        ))}
                                    </>
                                )
                            }
                        </Combobox.Context>
                    </Combobox.Content>
                </Combobox.Positioner>
            </Portal>
        </Combobox.Root>
    );
}

export { SearchableSelect };
export type { SelectItem };
