import { defaultConfig, defineRecipe } from "@chakra-ui/react";
import { border } from "@/theme/border";
import { brutalShadow } from "@/theme/brutal-shadow";

const textButton = {
    _active: { boxShadow: "none", transform: "none" },
    _disabled: { boxShadow: "none" },
    _focusVisible: {
        _hover: { boxShadow: "none" },
        boxShadow: "none",
        outline: "2px solid black",
        outlineOffset: "4px",
    },
    _hover: { boxShadow: "none", color: "muted" },
    bg: "transparent",
    borderColor: "transparent",
    boxShadow: "none",
    color: "ink",
    focusRingColor: "ink",
    focusVisibleRing: "outside",
    textDecoration: "underline",
    textUnderlineOffset: "0.2em",
} as const;

const { button, input, textarea } = defaultConfig.theme?.recipes ?? {};

const control = {
    ...border,
    _disabled: { cursor: "not-allowed", opacity: 0.5 },
    _invalid: {
        bg: "danger",
        borderColor: "red.600",
        boxShadow: brutalShadow("{colors.red.600}"),
    },
    bg: "paper",
    color: "ink",
    fontFamily: "mono",
} as const;

const controlRecipes = {
    button: defineRecipe({
        ...button,
        base: {
            ...button?.base,
            ...control,
            _active: {
                _focusVisible: { boxShadow: "none" },
                _hover: { boxShadow: "none" },
                boxShadow: "none",
                transform: "translate(4px, 4px)",
            },
            _disabled: {
                boxShadow: "brutal",
                cursor: "not-allowed",
                opacity: 0.5,
                transform: "none",
            },
            _focusVisible: {
                _hover: { boxShadow: brutalShadow("#000", -4) },
                boxShadow: brutalShadow("#000", -4),
            },
            _hover: { boxShadow: "brutalHover" },
            cursor: "pointer",
            focusVisibleRing: "none",
            fontWeight: "normal",
            textDecoration: "none",
            transition: "box-shadow 0.2s ease, transform 0.2s ease",
        },
        defaultVariants: { size: "md", variant: "outline" },
        variants: {
            size: {
                ...button?.variants?.size,
                md: {
                    fontSize: "md",
                    gap: "2",
                    height: "auto",
                    minH: "12",
                    px: "6",
                    py: "3",
                },
            },
            variant: {
                ghost: {
                    _disabled: { boxShadow: "none" },
                    _focusVisible: {
                        _hover: { boxShadow: "-4px -4px 0 #000" },
                        boxShadow: "-4px -4px 0 #000",
                    },
                    _hover: { boxShadow: "brutalHover" },
                    bg: "transparent",
                    borderColor: "transparent",
                    boxShadow: "none",
                    color: "ink",
                    textDecoration: "underline",
                    textUnderlineOffset: "0.2em",
                },
                outline: { bg: "paper", color: "ink" },
                plain: {
                    ...textButton,
                    borderWidth: "0",
                    height: "auto",
                    minH: "auto",
                    minW: "0",
                    px: "0",
                    py: "0",
                },
                solid: { bg: "ink", color: "paper" },
                subtle: {
                    _disabled: { boxShadow: "none" },
                    _focusVisible: {
                        _hover: { boxShadow: "-4px -4px 0 #000" },
                        boxShadow: "-4px -4px 0 #000",
                    },
                    _hover: {
                        bg: "gray.200",
                        boxShadow: "brutalHover",
                    },
                    bg: "gray.100",
                    borderColor: "transparent",
                    boxShadow: "none",
                    color: "ink",
                },
                surface: { bg: "gray.100", color: "ink" },
            },
        },
    }),
    input: defineRecipe({
        ...input,
        base: {
            ...input?.base,
            ...control,
        },
        variants: {
            size: {
                ...input?.variants?.size,
                md: {
                    "--input-height": "auto",
                    fontSize: "md",
                    minH: "12",
                    px: "3",
                    py: "3",
                },
            },
            variant: {
                flushed: { borderWidth: "0 0 2px", boxShadow: "none" },
                outline: {},
                subtle: { bg: "gray.100" },
            },
        },
    }),
    textarea: defineRecipe({
        ...textarea,
        base: {
            ...textarea?.base,
            ...control,
        },
        variants: {
            size: {
                ...textarea?.variants?.size,
                md: { fontSize: "md", px: "3", py: "3" },
            },
            variant: {
                flushed: { borderWidth: "0 0 2px", boxShadow: "none" },
                outline: {},
                subtle: { bg: "gray.100" },
            },
        },
    }),
};

export { control, controlRecipes };
