type SpectrumOptions = {
    frameSize?: number;
    hopSize?: number;
};

type SpectrumDefaults = {
    frameSize: number;
    hopSize: number;
};

const DEFAULT_FRAME_SIZE = 1024;

const DEFAULT_HOP_SIZE = 256;

/** Short-time magnitude spectra, via a radix-2 FFT with a Hann window. */
class Spectrum {
    static defaults(): SpectrumDefaults {
        return { frameSize: DEFAULT_FRAME_SIZE, hopSize: DEFAULT_HOP_SIZE };
    }

    /**
     * Magnitude spectrum per frame. Each frame holds frameSize/2 bins, where
     * bin k covers frequency k * sampleRate / frameSize.
     */
    static magnitudes(
        samples: Float32Array,
        options: SpectrumOptions = {}
    ): Float32Array[] {
        const frameSize = options.frameSize ?? DEFAULT_FRAME_SIZE;
        const hopSize = options.hopSize ?? DEFAULT_HOP_SIZE;
        const window = hann(frameSize);
        const bins = frameSize / 2;
        const frames: Float32Array[] = [];

        for (
            let start = 0;
            start + frameSize <= samples.length;
            start += hopSize
        ) {
            const real = new Float64Array(frameSize);
            const imaginary = new Float64Array(frameSize);

            for (let index = 0; index < frameSize; index += 1) {
                real[index] = samples[start + index] * window[index];
            }

            fft(real, imaginary);

            const magnitude = new Float32Array(bins);

            for (let bin = 0; bin < bins; bin += 1) {
                magnitude[bin] = Math.hypot(real[bin], imaginary[bin]);
            }

            frames.push(magnitude);
        }

        return frames;
    }
}

function hann(size: number): Float64Array {
    const window = new Float64Array(size);

    for (let index = 0; index < size; index += 1) {
        window[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / size);
    }

    return window;
}

/** In-place iterative radix-2 Cooley-Tukey FFT; size must be a power of two. */
function fft(real: Float64Array, imaginary: Float64Array): void {
    const size = real.length;

    // bit-reversal permutation
    for (let index = 1, mirror = 0; index < size; index += 1) {
        let bit = size >> 1;

        for (; (mirror & bit) !== 0; bit >>= 1) {
            mirror ^= bit;
        }

        mirror ^= bit;

        if (index < mirror) {
            [real[index], real[mirror]] = [real[mirror], real[index]];
            [imaginary[index], imaginary[mirror]] = [
                imaginary[mirror],
                imaginary[index],
            ];
        }
    }

    for (let length = 2; length <= size; length <<= 1) {
        const angle = (-2 * Math.PI) / length;
        const wRe = Math.cos(angle);
        const wIm = Math.sin(angle);

        for (let start = 0; start < size; start += length) {
            let curRe = 1;
            let curIm = 0;

            for (let offset = 0; offset < length / 2; offset += 1) {
                const even = start + offset;
                const odd = even + length / 2;
                const spunRe = real[odd] * curRe - imaginary[odd] * curIm;
                const spunIm = real[odd] * curIm + imaginary[odd] * curRe;

                real[odd] = real[even] - spunRe;
                imaginary[odd] = imaginary[even] - spunIm;
                real[even] += spunRe;
                imaginary[even] += spunIm;

                const nextRe = curRe * wRe - curIm * wIm;

                curIm = curRe * wIm + curIm * wRe;
                curRe = nextRe;
            }
        }
    }
}

export { Spectrum };
