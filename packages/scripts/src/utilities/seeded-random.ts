import { isEmpty } from "lodash-es";

/**
 * A seeded stream of pseudo-random numbers (mulberry32). Use CoreUtils.random
 * for a single choice.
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
