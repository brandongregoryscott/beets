import type { SourceFile } from "./source-tree.ts";

class OutputPaths {
    /** macOS staging paths may be case-insensitive and normalize Unicode. */
    static key(id: string): string {
        return id.normalize("NFC").toLowerCase();
    }

    static requireFreeVariant(
        source: SourceFile,
        variantId: string,
        sourcePaths?: ReadonlyMap<string, string>
    ): void {
        const claimed = sourcePaths?.get(OutputPaths.key(variantId));

        if (claimed != null) {
            throw new Error(
                `${source.path} generates "${variantId}.mp3", which is also used by ${claimed}`
            );
        }
    }
}

export { OutputPaths };
