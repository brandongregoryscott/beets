import type { SampleTrigger } from "@beets/common";
import { isEmpty, sumBy } from "lodash-es";

type PatternHit = {
    /** Musical length in ticks, from a sustain run */
    lengthTicks: number;

    /** Ticks from the start of the pattern */
    tick: number;

    /** 0-1 */
    velocity: number;
};

type ExpandOptions = {
    /** Scribbletune pattern, e.g. "x--x--x---x-----" */
    pattern: string;

    /** Note value one step represents; defaults to a sixteenth */
    subdiv?: string;
};

type ToTriggersOptions = {
    /** Bar the pattern starts on */
    barOffset?: number;

    /** Seconds to play each hit for; undefined plays the sample out */
    duration?: number;

    /** The part this event belongs to, independent of which sample it uses. */
    layer?: string;

    /** Seconds into the buffer, for a chopped slice */
    offset?: number;

    pattern: string;

    sampleId: string;

    subdiv?: string;

    transpose?: number;

    /** Lane level, multiplied into each hit's velocity */
    volume?: number;
};

type PatternNode = "_" | "-" | "x" | PatternNode[];

/** A sixteenth is 32 ticks and a 4/4 bar is 512. */
const TICKS_PER_QUARTER = 128;

const QUARTERS_PER_BAR = 4;

const TICKS_PER_BAR = TICKS_PER_QUARTER * QUARTERS_PER_BAR;

const DEFAULT_VELOCITY = 100 / 127;

const SUBDIV_TICKS: Record<string, number> = {
    "16n": 32,
    "1m": 2048,
    "1n": 512,
    "2m": 4096,
    "2n": 256,
    "3m": 6144,
    "4m": 8192,
    "4n": 128,
    "8n": 64,
};

/** `R` is excluded because it breaks determinism. */
const ALLOWED_PATTERN = /^[x\-_[\]]+$/;

/** Expands rhythm notation into sample triggers, deterministically. */
class PatternEngine {
    static expand(options: ExpandOptions): PatternHit[] {
        const events = eventsFor(options);
        const hits: PatternHit[] = [];
        let tick = 0;

        events.forEach((event) => {
            if (event.hit) {
                hits.push({
                    lengthTicks: event.length,
                    tick,
                    velocity: DEFAULT_VELOCITY,
                });
            }

            tick += event.length;
        });

        return hits;
    }

    static lengthInBars(options: ExpandOptions): number {
        const events = eventsFor(options);
        const ticks = sumBy(events, (event) => event.length);

        return ticks / TICKS_PER_BAR;
    }

    /**
     * Ticks to a bars:beats:sixteenths string. Sixteenths may be fractional.
     */
    static tickToTransportTime(tick: number, barOffset = 0): string {
        const totalQuarters = tick / TICKS_PER_QUARTER;
        const bars = Math.floor(totalQuarters / QUARTERS_PER_BAR);
        const remainingQuarters = totalQuarters - bars * QUARTERS_PER_BAR;
        const beats = Math.floor(remainingQuarters);
        const sixteenths = (remainingQuarters - beats) * 4;

        return `${bars + barOffset}:${beats}:${round(sixteenths)}`;
    }

    static toTriggers(options: ToTriggersOptions): SampleTrigger[] {
        const {
            barOffset = 0,
            duration,
            layer,
            offset = 0,
            pattern,
            sampleId,
            subdiv,
            transpose,
            volume = 1,
        } = options;

        return PatternEngine.expand({ pattern, subdiv }).map((hit) => ({
            duration,
            layer,
            offset,
            sampleId,
            time: PatternEngine.tickToTransportTime(hit.tick, barOffset),
            transpose,
            velocity: hit.velocity * volume,
        }));
    }

    /** Rejects the one pattern character that would break determinism. */
    static validate(pattern: string): void {
        parsePattern(pattern);
    }
}

function parsePattern(pattern: string): PatternNode[] {
    if (pattern.includes("R")) {
        throw new Error(
            `Pattern "${pattern}" uses R, which picks a note with ` +
                "Math.random. Use an explicit pattern or a seeded choice instead."
        );
    }

    if (!ALLOWED_PATTERN.test(pattern)) {
        throw new Error(
            `Pattern "${pattern}" has characters outside x - _ [ ]`
        );
    }

    let index = 0;

    const read = (nested: boolean): PatternNode[] => {
        const nodes: PatternNode[] = [];

        while (index < pattern.length) {
            const character = pattern[index++];

            if (character === "]") {
                if (!nested || isEmpty(nodes)) {
                    throw new Error("Invalid pattern subdivision");
                }

                return nodes;
            }

            if (character === "[") {
                nodes.push(read(true));
            } else {
                nodes.push(character as "_" | "-" | "x");
            }
        }

        if (nested) {
            throw new Error("Unclosed pattern subdivision");
        }

        return nodes;
    };

    return read(false);
}

/** Include rests until durations and sustains have been resolved. */
function eventsFor(parameter: ExpandOptions) {
    const { pattern, subdiv = "16n" } = parameter;

    const events: { hit: boolean; length: number }[] = [];

    const expand = (
        nodes: PatternNode[],
        length: number,
        parentLength?: number
    ): void => {
        let elapsed = 0;

        nodes.forEach((node, index) => {
            if (Array.isArray(node)) {
                expand(
                    node,
                    Math.round(length / node.length),
                    node.length % 2 !== 0 || length % 2 !== 0
                        ? length
                        : undefined
                );
                elapsed += length;

                return;
            }

            if (node !== "_") {
                events.push({ hit: node === "x", length });
                elapsed += length;
            } else if (!isEmpty(events)) {
                events[events.length - 1].length += length;
                elapsed += length;
            }

            if (
                parentLength == null ||
                elapsed === parentLength ||
                index !== nodes.length - 1
            ) {
                return;
            }

            // Rounds odd subdivisions to integer ticks; changing this would
            // alter existing rhythms.
            const last = events[events.length - 1];

            if (last == null) {
                throw new Error("Subdivision must contain a hit or rest");
            }

            const difference = Math.abs(parentLength - elapsed);

            last.length += last.length > difference ? -difference : difference;
        });
    };

    expand(parsePattern(pattern), SUBDIV_TICKS[subdiv] ?? SUBDIV_TICKS["4n"]);

    return events;
}

function round(value: number): number {
    return Math.round(value * 1e6) / 1e6;
}

export { PatternEngine };
