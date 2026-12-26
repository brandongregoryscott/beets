import { sum } from "lodash-es";

/**
 * Select an index using one explicit draw in [0, 1). Callers own random
 * streams, weight policy and the fallback when no positive weight exists.
 */
function weightedIndex(
    weights: readonly number[],
    draw: number
): number | undefined {
    const total = sum(weights);

    if (total <= 0) {
        return undefined;
    }

    let remaining = draw * total;

    for (let index = 0; index < weights.length; index += 1) {
        remaining -= weights[index];

        if (remaining < 0) {
            return index;
        }
    }

    // Floating point subtraction can leave a small remainder.
    return weights.length - 1;
}

export { weightedIndex };
