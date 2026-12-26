const border = {
    borderColor: "ink",
    borderRadius: "0",
    borderStyle: "solid",
    borderWidth: "2px",
    boxShadow: "brutal",
} as const;

function brutalShadow(color: string, offset = 4): string {
    return `${offset}px ${offset}px 0 ${color}`;
}

export { border, brutalShadow };
