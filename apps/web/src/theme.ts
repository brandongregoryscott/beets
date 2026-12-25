import {
    createSystem,
    defaultConfig,
    defineConfig,
    defineSlotRecipe,
} from "@chakra-ui/react";
import {
    comboboxAnatomy,
    dialogAnatomy,
    selectAnatomy,
    sliderAnatomy,
    toastAnatomy,
} from "@chakra-ui/react/anatomy";
import { border } from "@/theme/border";
import { brutalShadow } from "@/theme/brutal-shadow";
import { control, controlRecipes } from "@/theme/control-recipes";

const feedbackPanel = {
    ...border,
    color: "ink",
    gap: "3",
    p: "4",
} as const;

const feedbackBackground = {
    error: "danger",
    info: "info",
    neutral: "gray.100",
    success: "green.100",
    warning: "warning",
} as const;

const paperPanel = { ...border, bg: "paper", color: "ink" } as const;

const pickerBase = {
    content: paperPanel,
    item: {
        _highlighted: { bg: "ink", color: "paper" },
        borderRadius: "0",
    },
} as const;

const alertSlots = ["root", "content", "title", "description", "indicator"];

const cardSlots = ["root", "header", "body", "footer", "title", "description"];

const comboboxSlots = comboboxAnatomy.keys();

const selectSlots = selectAnatomy.keys();

const toastSlots = toastAnatomy.keys();

const { recipes = {}, slotRecipes = {} } = defaultConfig.theme ?? {};

const { alert, card, combobox, select, toast } = slotRecipes;

// Shallow overrides keep omitted Chakra declarations omitted.
const config = defineConfig({
    ...defaultConfig,
    globalCss: {
        ...defaultConfig.globalCss,
        "*": {
            _motionReduce: {
                animation: "none !important",
                scrollBehavior: "auto !important",
                transition: "none !important",
            },
        },
    },
    theme: {
        ...defaultConfig.theme,
        recipes: { ...recipes, ...controlRecipes },
        slotRecipes: {
            ...slotRecipes,
            alert: defineSlotRecipe({
                ...alert,
                slots: alertSlots,
                variants: {
                    ...alert?.variants,
                    status: {
                        error: { root: { bg: feedbackBackground.error } },
                        info: { root: { bg: feedbackBackground.info } },
                        neutral: { root: { bg: feedbackBackground.neutral } },
                        success: { root: { bg: feedbackBackground.success } },
                        warning: { root: { bg: feedbackBackground.warning } },
                    },
                    variant: {
                        outline: { root: { bg: "paper" } },
                        solid: { root: { bg: "ink", color: "paper" } },
                        subtle: {},
                        surface: {},
                    },
                },
            }),
            card: {
                ...card,
                defaultVariants: { size: "sm", variant: "outline" },
                slots: cardSlots,
                variants: {
                    ...card?.variants,
                    variant: {
                        elevated: { root: { boxShadow: "brutalHover" } },
                        outline: {},
                        subtle: { root: { bg: "gray.100" } },
                    },
                },
            },
            combobox: defineSlotRecipe({
                ...combobox,
                base: {
                    ...combobox?.base,
                    input: {
                        ...combobox?.base?.input,
                        ...control,
                    },
                },
                slots: comboboxSlots,
                variants: {
                    ...combobox?.variants,
                    size: {
                        ...combobox?.variants?.size,
                        md: {
                            ...combobox?.variants?.size?.md,
                            input: {
                                fontSize: "md",
                                height: "auto",
                                minH: "12",
                                pe: "8",
                                ps: "3",
                                py: "3",
                            },
                        },
                    },
                },
            }),
            progress: defineSlotRecipe({
                base: {
                    label: { display: "block", mb: "2" },
                    range: {
                        _indeterminate: {
                            animation:
                                "indeterminate 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite",
                            width: "40%",
                        },
                        bg: "ink",
                        height: "full",
                        transition: "width 0.2s ease",
                    },
                    root: { width: "full" },
                    track: {
                        ...border,
                        bg: "#e0e0e0",
                        height: "1.5rem",
                        overflow: "hidden",
                        position: "relative",
                    },
                },
                slots: ["root", "track", "range", "label", "valueText"],
            }),
            select: defineSlotRecipe({
                ...select,
                base: {
                    ...select?.base,
                    trigger: {
                        ...select?.base?.trigger,
                        ...control,
                    },
                },
                slots: selectSlots,
                variants: {
                    ...select?.variants,
                    size: {
                        ...select?.variants?.size,
                        md: {
                            ...select?.variants?.size?.md,
                            trigger: {
                                fontSize: "md",
                                height: "auto",
                                minH: "12",
                                pe: "8",
                                ps: "3",
                                py: "3",
                            },
                        },
                    },
                    variant: {
                        ...select?.variants?.variant,
                        outline: {
                            trigger: {
                                bg: "paper",
                                borderColor: "line",
                                borderWidth: "2px",
                                focusVisibleRing: "none",
                            },
                        },
                    },
                },
            }),
            toast: defineSlotRecipe({
                ...toast,
                base: {
                    ...toast?.base,
                    root: {
                        ...toast?.base?.root,
                        ...feedbackPanel,
                        bg: feedbackBackground.neutral,
                        ...Object.fromEntries(
                            Object.entries(feedbackBackground).map(
                                ([status, bg]) => [
                                    `&[data-type=${status}]`,
                                    { bg, color: "ink" },
                                ]
                            )
                        ),
                    },
                },
                slots: toastSlots,
            }),
        },
    },
});

const themeOverrides = defineConfig({
    globalCss: {
        "::selection": { bg: "ink", color: "paper" },
        a: {
            _hover: { color: "muted" },
            color: "inherit",
            textDecoration: "underline",
        },
        "body, #root": {
            height: "100vh",
            margin: 0,
            overflow: "hidden",
            width: "100%",
        },
        "button, a, input, textarea, select": {
            _focusVisible: {
                outline: "2px solid black",
                outlineOffset: "4px",
            },
        },
        "html, body": { bg: "canvas", color: "ink", fontFamily: "mono" },
        textarea: { resize: "vertical" },
    },
    theme: {
        keyframes: {
            indeterminate: {
                "0%": { transform: "translateX(-100%)" },
                "100%": { transform: "translateX(250%)" },
                "50%": { transform: "translateX(150%)" },
            },
        },
        slotRecipes: {
            alert: defineSlotRecipe({
                base: { root: feedbackPanel },
                slots: alertSlots,
            }),
            card: defineSlotRecipe({
                base: { root: paperPanel },
                slots: cardSlots,
            }),
            combobox: defineSlotRecipe({
                base: pickerBase,
                slots: comboboxSlots,
                variants: {
                    variant: {
                        outline: {
                            input: {
                                bg: "paper",
                                borderColor: "line",
                                borderWidth: "2px",
                                focusVisibleRing: "none",
                            },
                        },
                    },
                },
            }),
            dialog: defineSlotRecipe({
                base: {
                    content: paperPanel,
                    description: { color: "muted" },
                    footer: { flexWrap: "wrap" },
                    header: { flexDirection: "column" },
                    positioner: { padding: "4" },
                },
                defaultVariants: { placement: "center" },
                slots: dialogAnatomy.keys(),
            }),
            select: defineSlotRecipe({
                base: pickerBase,
                slots: selectSlots,
            }),
            toast: defineSlotRecipe({
                base: {
                    indicator: {
                        alignSelf: "flex-start",
                        boxSize: "1em",
                        marginBlockStart: "calc((1lh - 1em) / 2)",
                        textStyle: "md",
                    },
                    title: {
                        flex: "1",
                        marginEnd: "0",
                        minWidth: "0",
                        overflowWrap: "anywhere",
                        textStyle: "md",
                    },
                },
                slots: toastSlots,
            }),
        },
        tokens: {
            colors: {
                accent: { value: "#000" },
                canvas: { value: "#fff" },
                danger: { value: "#f8d7da" },
                info: { value: "#e7f5ff" },
                ink: { value: "#000" },
                line: { value: "#000" },
                muted: { value: "#666" },
                paper: { value: "#fff" },
                warning: { value: "#fff3cd" },
            },
            fonts: {
                body: { value: "{fonts.mono}" },
                heading: { value: "{fonts.mono}" },
                mono: { value: '"Roboto Mono", monospace' },
            },
            shadows: {
                brutal: { value: brutalShadow("#000") },
                brutalHover: { value: brutalShadow("#000", 6) },
            },
        },
    },
});

const sliderThumbShadow = "2px 2px 0 {colors.ink}";

const sliderOverrides = defineConfig({
    theme: {
        slotRecipes: {
            slider: defineSlotRecipe({
                base: {
                    control: {
                        _disabled: { cursor: "not-allowed" },
                        cursor: "pointer",
                    },
                    root: { _disabled: { opacity: 0.5 } },
                    thumb: {
                        _focusVisible: {
                            boxShadow: sliderThumbShadow,
                            outline: "2px solid {colors.ink}",
                            outlineOffset: "4px",
                        },
                        borderRadius: "0",
                        boxShadow: sliderThumbShadow,
                    },
                },
                defaultVariants: { size: "sm" },
                slots: sliderAnatomy.keys(),
                variants: {
                    orientation: {
                        horizontal: { control: { minHeight: "8" } },
                    },
                    size: {
                        sm: { root: { "--slider-track-size": "sizes.2" } },
                    },
                    variant: {
                        outline: {
                            range: { bg: "ink" },
                            thumb: {
                                _disabled: { bg: "paper", borderColor: "line" },
                                bg: "paper",
                                borderColor: "line",
                                borderStyle: "solid",
                            },
                            track: {
                                bg: "paper",
                                border: "1px solid",
                                borderColor: "line",
                                borderRadius: "0",
                                shadow: "none",
                            },
                        },
                    },
                },
            }),
        },
    },
});

const system = createSystem(config, themeOverrides, sliderOverrides);

// eslint-disable-next-line collation/export-matches-filename
export { system };
