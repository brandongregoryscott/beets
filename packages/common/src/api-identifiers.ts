import { isEmpty, isString } from "lodash-es";

class ApiIdentifiers {
    /** Unicode code points, matching the persisted Song stats identifier limit. */
    static readonly MAX_SONG_ID_LENGTH = 100;

    static isSongId(input: unknown): input is string {
        return (
            isString(input) &&
            !isEmpty(input) &&
            Array.from(input).length <= this.MAX_SONG_ID_LENGTH
        );
    }

    static isStationId(input: unknown): input is string {
        return (
            isString(input) &&
            /^[a-z0-9][a-z0-9-]{0,63}/.exec(input)?.[0] === input
        );
    }
}

export { ApiIdentifiers };
