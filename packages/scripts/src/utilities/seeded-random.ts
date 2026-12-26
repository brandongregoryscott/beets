import { isEmpty, sum } from "lodash-es";

/**
 * A seeded stream of pseudo-random numbers (mulberry32). Use the static
 * methods for a single choice.
 */
class SeededRandom {
    #state: number;

    constructor(seed: number) {
        // Mixes both halves so fractional seeds and large integer hashes spread
        // across 32 bits.
        const magnitude = Math.abs(seed);
        const whole = Math.trunc(magnitude);
        const fraction = magnitude - whole;

        this.#state = avalanche(
            Math.imul(whole | 0, 0x27d4eb2d) ^ Math.floor(fraction * 2 ** 24)
        );
    }

    static hashString(value: string) {
        let hash = 5381;

        for (let charIndex = 0; charIndex < value.length; charIndex += 1) {
            hash = (hash * 33) ^ value.charCodeAt(charIndex);
        }

        return hash >>> 0;
    }

    /** Returns a quasi-random number between 0-1 based on given seed number */
    static random(seed: number) {
        const scaled = Math.sin(seed) * 10000;

        return scaled - Math.floor(scaled);
    }

    /** Returns a quasi-random number between min-max based on given seed number */
    static randomFromInterval(min: number, max: number, seed: number) {
        return Math.floor(SeededRandom.random(seed) * (max - min + 1) + min);
    }

    /**
     * Select an index using one explicit draw in [0, 1). Callers own random
     * streams, weight policy and the fallback when no positive weight exists.
     */
    static weightedIndex(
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

    /** Next value in [0, 1). */
    next(): number {
        this.#state = (this.#state + 0x6d2b79f5) | 0;

        let value = Math.imul(
            this.#state ^ (this.#state >>> 15),
            1 | this.#state
        );

        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }

    /** Next integer in [min, max], inclusive. */
    nextInt(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }

    /** Picks one item, or undefined from an empty list. */
    pick<TItem>(items: TItem[]): TItem | undefined {
        if (isEmpty(items)) {
            return undefined;
        }

        return items[this.nextInt(0, items.length - 1)];
    }
}

/** Spreads small differences across every bit (murmur3's finaliser). */
function avalanche(value: number): number {
    let mixed = value | 0;

    mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);

    return (mixed ^ (mixed >>> 16)) | 0;
}

export { SeededRandom };
