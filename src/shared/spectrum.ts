export const MIN_FREQUENCY = 20;
export const MAX_FREQUENCY = 20000;
export const SPECTRUM_BINS = 192;
/** The level a spectrum reading gives for silence: the floor of every bin. */
export const SILENCE_DB = -140;

/** Log-spaced band centers between 20 Hz and 20 kHz. */
export function logFrequencies(count: number): Float32Array {
    const ratio = Math.log(MAX_FREQUENCY / MIN_FREQUENCY);
    return Float32Array.from(
        { length: count },
        (_, index) => MIN_FREQUENCY * Math.exp((ratio * index) / (count - 1)),
    );
}

export const SPECTRUM_FREQUENCIES = logFrequencies(SPECTRUM_BINS);

/**
 * Level in dB of a scaled FFT power, floored at -140 dB, rounded to single precision as the
 * per-bin levels used to be stored, so readings from power and from levels agree exactly.
 */
export function powerToDb(power: number): number {
    return Math.fround(10 * Math.log10(Math.max(power, 1e-14)));
}

/**
 * Reduces FFT bins to log-spaced bins: wide bands take the loudest FFT bin; narrow
 * low-frequency bands interpolate in dB between neighbouring bins.
 */
function reduceToLogBins(
    length: number,
    sampleRate: number,
    frequencies: Float32Array,
    level: (bin: number) => number,
    loudest: (from: number, to: number) => number,
): number[] {
    const binWidth = sampleRate / 2 / length;
    const count = frequencies.length;
    return Array.from(frequencies, (frequency, index) => {
        const lower = index > 0 ? Math.sqrt(frequency * frequencies[index - 1]) : frequency;
        const upper = index < count - 1 ? Math.sqrt(frequency * frequencies[index + 1]) : frequency;
        const from = Math.floor(lower / binWidth);
        const to = Math.min(length - 1, Math.ceil(upper / binWidth));
        let value: number;
        if (to - from <= 1) {
            const position = Math.min(frequency / binWidth, length - 1);
            const base = Math.floor(position);
            const next = Math.min(base + 1, length - 1);
            const fraction = position - base;
            value = level(base) * (1 - fraction) + level(next) * fraction;
        } else {
            value = loudest(from, to);
        }
        return Number.isFinite(value)
            ? Math.round(Math.max(value, SILENCE_DB) * 10) / 10
            : SILENCE_DB;
    });
}

/** Reduces the levels of FFT bins, in dB, to log-spaced bins; see {@link reduceToLogBins}. */
export function toLogSpectrum(
    fft: Float32Array,
    sampleRate: number,
    frequencies: Float32Array = SPECTRUM_FREQUENCIES,
): number[] {
    return reduceToLogBins(
        fft.length,
        sampleRate,
        frequencies,
        (bin) => fft[bin],
        (from, to) => {
            let value = -Infinity;
            for (let bin = from; bin <= to; bin++) {
                value = Math.max(value, fft[bin]);
            }
            return value;
        },
    );
}

/**
 * Reduces the scaled powers of FFT bins to log-spaced bins, the same as {@link toLogSpectrum}
 * of their {@link powerToDb} levels. The loudest bin of a band is found by its power, as the
 * level rises with it, so only the bins a reading uses are converted to dB.
 */
export function powerToLogSpectrum(
    power: Float64Array,
    sampleRate: number,
    frequencies: Float32Array = SPECTRUM_FREQUENCIES,
): number[] {
    return reduceToLogBins(
        power.length,
        sampleRate,
        frequencies,
        (bin) => powerToDb(power[bin]),
        (from, to) => {
            let value = -Infinity;
            for (let bin = from; bin <= to; bin++) {
                value = Math.max(value, power[bin]);
            }
            return powerToDb(value);
        },
    );
}
