type AmbienceGainOptions = {
    /** Measured integrated loudness, LUFS; null when it could not be measured */
    lufs: null | number;

    /** Measured true peak, dBTP */
    truePeak: number;
};

// Typical textures measure -21 to -25 LUFS.
const TARGET_LUFS = -24;

/**
 * Highest true peak a bed may reach, dBTP. Catches clipped beds that measure
 * quiet overall.
 */
const CEILING_DBTP = -3;

/**
 * Decides how far to turn a bed down. Only attenuates; loudnorm would also
 * boost quiet beds into a roar.
 */
class AmbienceLevel {
    /** Decibels to apply, never positive. 0 means leave the bed alone. */
    static gainFor(options: AmbienceGainOptions): number {
        const { lufs, truePeak } = options;

        // Too short to measure, so leave it alone.
        if (lufs == null) {
            return 0;
        }

        const forLoudness = TARGET_LUFS - lufs;
        const forPeak = CEILING_DBTP - truePeak;

        // One decimal keeps the filter string and manifest readable.
        return round(Math.min(0, forLoudness, forPeak));
    }

    static get ceiling(): number {
        return CEILING_DBTP;
    }

    static get target(): number {
        return TARGET_LUFS;
    }
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}

export { AmbienceLevel };
