import { Flags } from "@oclif/core";
import { isEmpty } from "lodash-es";

const contentUrl = Flags.string({
    description: "Explicit PocketBase URL (HTTP or HTTPS)",
    parse: async (value) => {
        const url = new URL(value);

        if (
            !["http:", "https:"].includes(url.protocol) ||
            !isEmpty(url.username) ||
            !isEmpty(url.password) ||
            !isEmpty(url.search) ||
            !isEmpty(url.hash)
        ) {
            throw new Error(
                "Provide an HTTP(S) PocketBase URL without embedded credentials, query or fragment"
            );
        }

        return url.toString();
    },
    required: true,
});

export { contentUrl };
