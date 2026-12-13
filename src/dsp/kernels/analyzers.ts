import type {
    AnalyzerChannel,
    SpectrogramParams,
    SpectrumParams,
    StereoParams,
} from '../../shared/effects';
import { SPECTRUM_BINS, logFrequencies, toLogSpectrum } from '../../shared/spectrum';
import { FFT, hannWindow } from '../fft';
import type { Kernel } from './kernel';

const HISTORY = 8192;
const HISTORY_MASK = HISTORY - 1;

/** Records the most recent stereo samples without altering the signal. */
class Tap {
    readonly left = new Float32Array(HISTORY);
    readonly right = new Float32Array(HISTORY);
    position = 0;

    write(left: Float32Array, right: Float32Array, frames: number) {
        const historyLeft = this.left;
        const historyRight = this.right;
        let position = this.position;
        for (let i = 0; i < frames; i++) {
            historyLeft[position] = left[i];
            historyRight[position] = right[i];
            position = position + 1 === HISTORY ? 0 : position + 1;
        }
        this.position = position;
    }

    /** Index of the sample `age` samples ago (0 is the newest). */
    index(age: number) {
        return (this.position - 1 - age) & HISTORY_MASK;
    }

    reset() {
        this.left.fill(0);
        this.right.fill(0);
    }
}

function mixChannel(channel: AnalyzerChannel, l: number, r: number): number {
    switch (channel) {
        case 'left':
            return l;
        case 'right':
            return r;
        case 'side':
            return (l - r) * 0.5;
        case 'mono':
        case 'mid':
            return (l + r) * 0.5;
    }
}

/**
 * Computes a Hann-windowed FFT of the tapped signal and reduces it to log-spaced bins.
 * Levels are normalized so a full-scale sine reads 0 dBFS.
 */
export class SpectrumTap implements Kernel<{ channel: AnalyzerChannel; fftSize: number }> {
    private readonly tap = new Tap();
    private channel: AnalyzerChannel = 'mono';
    private fft = new FFT(4096);
    private window = hannWindow(4096);
    private re = new Float64Array(4096);
    private im = new Float64Array(4096);
    private magnitudes = new Float32Array(2048);
    private readonly frequencies: Float32Array;

    constructor(
        private readonly sampleRate: number,
        bins: number,
    ) {
        this.frequencies = logFrequencies(bins);
    }

    setParams(p: { channel: AnalyzerChannel; fftSize: number }) {
        this.channel = p.channel;
        if (p.fftSize !== this.fft.size) {
            this.fft = new FFT(p.fftSize);
            this.window = hannWindow(p.fftSize);
            this.re = new Float64Array(p.fftSize);
            this.im = new Float64Array(p.fftSize);
            this.magnitudes = new Float32Array(p.fftSize / 2);
        }
    }

    process(left: Float32Array, right: Float32Array, frames: number) {
        this.tap.write(left, right, frames);
    }

    reset() {
        this.tap.reset();
    }

    takeMeters(): number[] {
        const n = this.fft.size;
        const { left, right } = this.tap;
        for (let i = 0; i < n; i++) {
            const index = this.tap.index(n - 1 - i);
            this.re[i] = mixChannel(this.channel, left[index], right[index]) * this.window[i];
            this.im[i] = 0;
        }
        this.fft.forward(this.re, this.im);
        const scale = powerScale(n);
        for (let k = 0; k < n / 2; k++) {
            const re = this.re[k];
            const im = this.im[k];
            this.magnitudes[k] = powerToDb((re * re + im * im) * scale);
        }
        return toLogSpectrum(this.magnitudes, this.sampleRate, this.frequencies);
    }
}

/**
 * Factor from the squared magnitude of a bin of a Hann-windowed FFT of size `n` to the power of
 * a sine, so a full-scale one reads 0 dBFS: a Hann window sums to n/2, and doubling restores the
 * energy of the negative frequencies.
 */
function powerScale(n: number): number {
    return (4 / n) * (4 / n);
}

/** Level in dB of a scaled power, floored at -140 dB. */
function powerToDb(power: number): number {
    return 10 * Math.log10(Math.max(power, 1e-14));
}

/**
 * Two mono spectra, such as of an effect's input and output, from one complex FFT: the first
 * signal goes into the real part and the second into the imaginary part. Reads the same as two
 * {@link SpectrumTap}s with the mono channel, at half the cost.
 */
export class SpectrumPair {
    private readonly first = new Tap();
    private readonly second = new Tap();
    private readonly fft: FFT;
    private readonly window: Float64Array;
    private readonly re: Float64Array;
    private readonly im: Float64Array;
    private readonly firstMagnitudes: Float32Array;
    private readonly secondMagnitudes: Float32Array;
    private readonly frequencies: Float32Array;

    constructor(
        private readonly sampleRate: number,
        bins: number,
        fftSize: number,
    ) {
        this.fft = new FFT(fftSize);
        this.window = hannWindow(fftSize);
        this.re = new Float64Array(fftSize);
        this.im = new Float64Array(fftSize);
        this.firstMagnitudes = new Float32Array(fftSize / 2);
        this.secondMagnitudes = new Float32Array(fftSize / 2);
        this.frequencies = logFrequencies(bins);
    }

    writeFirst(left: Float32Array, right: Float32Array, frames: number) {
        this.first.write(left, right, frames);
    }

    writeSecond(left: Float32Array, right: Float32Array, frames: number) {
        this.second.write(left, right, frames);
    }

    reset() {
        this.first.reset();
        this.second.reset();
    }

    /** The log spectra of both signals over the most recent FFT window. */
    take(): [number[], number[]] {
        const n = this.fft.size;
        const { re, im, first, second } = this;
        for (let i = 0; i < n; i++) {
            const a = first.index(n - 1 - i);
            const b = second.index(n - 1 - i);
            re[i] = (first.left[a] + first.right[a]) * 0.5 * this.window[i];
            im[i] = (second.left[b] + second.right[b]) * 0.5 * this.window[i];
        }
        this.fft.forward(re, im);
        // Separate the two real spectra: A = (Z[k] + conj Z[n-k]) / 2, B = (Z[k] - conj Z[n-k]) / 2i.
        const scale = powerScale(n) / 4;
        for (let k = 0; k < n / 2; k++) {
            const mirror = (n - k) & (n - 1);
            const zr = re[k];
            const zi = im[k];
            const mr = re[mirror];
            const mi = im[mirror];
            const aRe = zr + mr;
            const aIm = zi - mi;
            const bRe = zi + mi;
            const bIm = mr - zr;
            this.firstMagnitudes[k] = powerToDb((aRe * aRe + aIm * aIm) * scale);
            this.secondMagnitudes[k] = powerToDb((bRe * bRe + bIm * bIm) * scale);
        }
        return [
            toLogSpectrum(this.firstMagnitudes, this.sampleRate, this.frequencies),
            toLogSpectrum(this.secondMagnitudes, this.sampleRate, this.frequencies),
        ];
    }
}

export class SpectrumKernel extends SpectrumTap implements Kernel<SpectrumParams> {
    constructor(sampleRate: number) {
        super(sampleRate, SPECTRUM_BINS);
    }
}

export const SPECTROGRAM_BINS = 256;

export class SpectrogramKernel extends SpectrumTap implements Kernel<SpectrogramParams> {
    constructor(sampleRate: number) {
        super(sampleRate, SPECTROGRAM_BINS);
    }
}

export const STEREO_POINTS = 256;
const STEREO_WINDOW = 2048;

/** Layout of the readings produced by {@link StereoKernel}. */
export const STEREO_FIELDS = {
    correlation: 0,
    balance: 1,
    width: 2,
    peak: 3,
    points: 4,
    /** Start of the per-band readings of the image by frequency. */
    bands: 4 + STEREO_POINTS * 2,
};

/** Log-spaced bands of the image by frequency. */
export const STEREO_BANDS = 48;
/** Readings per band: level (dB), position (-1 left .. 1 right), width (S/M), correlation. */
export const STEREO_BAND_FIELDS = { level: 0, position: 1, width: 2, correlation: 3, size: 4 };
const STEREO_FFT = 4096;
/** Bins per band at least, so the lowest bands do not rest on a single bin. */
const STEREO_MIN_BINS = 3;
/**
 * Time constant of the per-band averages. One FFT frame holds only a few bins in the low bands,
 * far too few to estimate correlation, so the band energies are averaged over several frames.
 */
const STEREO_AVERAGE_SECONDS = 0.4;

function round(value: number) {
    return Math.round(value * 10000) / 10000;
}

/**
 * Stereo statistics over the most recent window: phase correlation (-1..1), balance in dB
 * (positive is louder left), side-to-mid ratio, peak, and interleaved L/R sample pairs for
 * the goniometer.
 */
export class StereoKernel implements Kernel<StereoParams> {
    private readonly tap = new Tap();
    private readonly fft = new FFT(STEREO_FFT);
    private readonly window = hannWindow(STEREO_FFT);
    private readonly re = new Float64Array(STEREO_FFT);
    private readonly im = new Float64Array(STEREO_FFT);
    /** FFT bin range of each band, inclusive. */
    private readonly bandBins: [number, number][];
    private readonly levelOffset: number;
    /** Running averages of the left, right and cross energies, three per band. */
    private readonly averages = new Float64Array(STEREO_BANDS * 3);
    /** Samples written since the last reading, which sets how far the averages move. */
    private pending = 0;
    private readonly averageSamples: number;

    constructor(sampleRate: number) {
        this.averageSamples = STEREO_AVERAGE_SECONDS * sampleRate;
        const frequencies = logFrequencies(STEREO_BANDS);
        const binWidth = sampleRate / STEREO_FFT;
        const last = STEREO_FFT / 2 - 1;
        this.bandBins = Array.from(frequencies, (frequency, index) => {
            const lower = index > 0 ? Math.sqrt(frequency * frequencies[index - 1]) : frequency;
            const upper =
                index < STEREO_BANDS - 1
                    ? Math.sqrt(frequency * frequencies[index + 1])
                    : frequency;
            const from = Math.min(last, Math.max(1, Math.round(lower / binWidth)));
            const to = Math.min(last, Math.max(from, Math.round(upper / binWidth) - 1));
            if (to - from + 1 >= STEREO_MIN_BINS) {
                return [from, to];
            }
            // Too narrow: widen around the band's own bin.
            const start = Math.min(
                last - STEREO_MIN_BINS + 1,
                Math.max(1, Math.round(frequency / binWidth) - (STEREO_MIN_BINS >> 1)),
            );
            return [start, start + STEREO_MIN_BINS - 1];
        });
        // A full-scale sine in both channels reads about 0 dB.
        const windowSum = this.window.reduce((total, value) => total + value, 0);
        this.levelOffset = -20 * Math.log10(windowSum / 2);
    }

    setParams(_params: StereoParams) {}

    process(left: Float32Array, right: Float32Array, frames: number) {
        this.tap.write(left, right, frames);
        this.pending += frames;
    }

    reset() {
        this.tap.reset();
        this.averages.fill(0);
        this.pending = 0;
    }

    takeMeters(): number[] {
        const { left, right } = this.tap;
        let lr = 0;
        let ll = 0;
        let rr = 0;
        let mid = 0;
        let side = 0;
        let peak = 0;
        for (let age = 0; age < STEREO_WINDOW; age++) {
            const index = this.tap.index(age);
            const l = left[index];
            const r = right[index];
            lr += l * r;
            ll += l * l;
            rr += r * r;
            mid += (l + r) * (l + r);
            side += (l - r) * (l - r);
            peak = Math.max(peak, Math.abs(l), Math.abs(r));
        }
        const silent = ll + rr < 1e-10;
        const correlation = silent ? 0 : lr / Math.sqrt(Math.max(ll * rr, 1e-20));
        const balance = silent ? 0 : 10 * Math.log10(Math.max(ll, 1e-12) / Math.max(rr, 1e-12));
        const width = silent ? 0 : Math.sqrt(side / Math.max(mid, 1e-12));
        const points = Array.from({ length: STEREO_POINTS * 2 }, (_, i) => {
            const index = this.tap.index(STEREO_POINTS - 1 - (i >> 1));
            return round(i & 1 ? right[index] : left[index]);
        });
        return [
            round(Math.max(-1, Math.min(1, correlation))),
            round(Math.max(-60, Math.min(60, balance))),
            round(Math.min(width, 10)),
            round(peak),
            ...points,
            ...this.bands(),
        ];
    }

    /**
     * Stereo statistics per band from one FFT of both channels (left in the real part, right
     * in the imaginary part).
     */
    private bands(): number[] {
        const n = STEREO_FFT;
        const { left, right } = this.tap;
        for (let i = 0; i < n; i++) {
            const index = this.tap.index(n - 1 - i);
            this.re[i] = left[index] * this.window[i];
            this.im[i] = right[index] * this.window[i];
        }
        this.fft.forward(this.re, this.im);
        const weight = 1 - Math.exp(-this.pending / this.averageSamples);
        this.pending = 0;
        const averages = this.averages;
        return this.bandBins.flatMap(([from, to], band) => {
            let ll = 0;
            let rr = 0;
            let lr = 0;
            for (let k = from; k <= to; k++) {
                const zr = this.re[k];
                const zi = this.im[k];
                const mr = this.re[n - k];
                const mi = this.im[n - k];
                // Separate the two real spectra: L = (Z[k] + conj Z[n-k]) / 2,
                // R = (Z[k] - conj Z[n-k]) / 2i.
                const lRe = (zr + mr) / 2;
                const lIm = (zi - mi) / 2;
                const rRe = (zi + mi) / 2;
                const rIm = (mr - zr) / 2;
                ll += lRe * lRe + lIm * lIm;
                rr += rRe * rRe + rIm * rIm;
                lr += lRe * rRe + lIm * rIm;
            }
            const count = to - from + 1;
            const slot = band * 3;
            averages[slot] += (ll - averages[slot]) * weight;
            averages[slot + 1] += (rr - averages[slot + 1]) * weight;
            averages[slot + 2] += (lr - averages[slot + 2]) * weight;
            // The level follows the current frame; the image uses the averages.
            const total = ll + rr;
            const averageL = averages[slot];
            const averageR = averages[slot + 1];
            const averageLr = averages[slot + 2];
            const averageTotal = averageL + averageR;
            if (total / count < 1e-14 || averageTotal / count < 1e-14) {
                return [-140, 0, 0, 0];
            }
            // Rounding can push either one just below zero for mono or anti-phase content.
            const mid = Math.max(0, averageTotal + 2 * averageLr);
            const side = Math.max(0, averageTotal - 2 * averageLr);
            const correlation = averageLr / Math.sqrt(Math.max(averageL * averageR, 1e-30));
            return [
                Math.round(
                    Math.max(-140, 10 * Math.log10(total / 2 / count) + this.levelOffset) * 10,
                ) / 10,
                round((averageR - averageL) / averageTotal),
                round(Math.min(10, Math.sqrt(side / Math.max(mid, 1e-20)))),
                round(Math.max(-1, Math.min(1, correlation))),
            ];
        });
    }
}
