type AuthoringDocumentOptions = {
    disabledMessage?: string;
    invalidJson: string;
    limit: string;
    tooLarge: string;
};

const AUTHORING_DOCUMENT = Symbol("AuthoringDocument");

// eslint-disable-next-line collation/export-matches-filename
export { AUTHORING_DOCUMENT };
export type { AuthoringDocumentOptions };
