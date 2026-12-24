import { describe, expect, it } from 'vitest';
import { FFT } from '../src/dsp/fft';
import {
    SPECTROGRAM_BINS,
    STEREO_BANDS,
    STEREO_BAND_FIELDS,
    STEREO_FIELDS,
    SpectrogramKernel,
    SpectrumKernel,
    SpectrumPair,
    SpectrumTap,
    StereoKernel,
} from '../src/dsp/kernels/analyzers';
import { defaultParams } from '../src/shared/effects';
import {
    SPECTRUM_BINS,
    SPECTRUM_FREQUENCIES,
    logFrequencies,
    powerToDb,
    powerToLogSpectrum,
    toLogSpectrum,
} from '../src/shared/spectrum';
import { SAMPLE_RATE, noise, processStereo, sine } from './helpers';

describe('FFT', () => {
    it('matches the transform worked out directly, for even and odd numbers of stages', () => {
        [2, 4, 8, 16, 32, 2048, 4096, 8192].forEach((size) => {
            const inputRe = noise(size / SAMPLE_RATE, 1, 3);
            const inputIm = noise(size / SAMPLE_RATE, 1, 4);
            const re = Float64Array.from(inputRe);
            const im = Float64Array.from(inputIm);
            new FFT(size).forward(re, im);
            const bins = new Set(
                [0, 1, size / 4, size / 2 - 1, size / 2, size - 1].map(Math.floor),
            );
            bins.forEach((bin) => {
                let sumRe = 0;
                let sumIm = 0;
                for (let i = 0; i < size; i++) {
                    const angle = (-2 * Math.PI * ((bin * i) % size)) / size;
                    sumRe += inputRe[i] * Math.cos(angle) - inputIm[i] * Math.sin(angle);
                    sumIm += inputRe[i] * Math.sin(angle) + inputIm[i] * Math.cos(angle);
                }
                expect(re[bin]).toBeCloseTo(sumRe, 8);
                expect(im[bin]).toBeCloseTo(sumIm, 8);
            });
        });
    });

    it('finds the bin of a complex exponential', () => {
        const fft = new FFT(64);
        const re = Float64Array.from({ length: 64 }, (_, i) =>
            Math.cos((2 * Math.PI * 5 * i) / 64),
        );
        const im = Float64Array.from({ length: 64 }, (_, i) =>
            Math.sin((2 * Math.PI * 5 * i) / 64),
        );
        fft.forward(re, im);
        const magnitudes = Array.from(re, (value, i) => Math.hypot(value, im[i]));
        expect(magnitudes[5]).toBeCloseTo(64, 6);
        expect(magnitudes.filter((_, i) => i !== 5).every((value) => value < 1e-9)).toBe(true);
    });

    it('rejects sizes that are not powers of two', () => {
        expect(() => new FFT(1000)).toThrow();
    });
});

describe('spectrum analyzer', () => {
    it('reads a full-scale sine near 0 dBFS at its frequency', () => {
        const kernel = new SpectrumKernel(SAMPLE_RATE);
        kernel.setParams(defaultParams('spectrum'));
        const signal = sine(1000, 0.2, 1);
        const [left] = processStereo(signal, signal, (l, r, frames) =>
            kernel.process(l, r, frames),
        );
        expect(left).toEqual(signal);
        const spectrum = kernel.takeMeters();
        expect(spectrum).toHaveLength(SPECTRUM_BINS);
        const loudest = spectrum.indexOf(Math.max(...spectrum));
        expect(SPECTRUM_FREQUENCIES[loudest]).toBeGreaterThan(900);
        expect(SPECTRUM_FREQUENCIES[loudest]).toBeLessThan(1100);
        expect(spectrum[loudest]).toBeGreaterThan(-2);
        expect(spectrum[loudest]).toBeLessThan(0.5);
    });

    it('analyzes the selected channel', () => {
        const kernel = new SpectrumKernel(SAMPLE_RATE);
        kernel.setParams({ ...defaultParams('spectrum'), channel: 'side' });
        const signal = sine(1000, 0.2, 0.5);
        processStereo(signal, signal, (l, r, frames) => kernel.process(l, r, frames));
        expect(Math.max(...kernel.takeMeters())).toBeLessThan(-100);
    });

    it('uses the higher spectrogram resolution', () => {
        const kernel = new SpectrogramKernel(SAMPLE_RATE);
        kernel.setParams({ ...defaultParams('spectrogram'), fftSize: 8192 });
        const signal = noise(0.2, 0.5);
        processStereo(signal, signal, (l, r, frames) => kernel.process(l, r, frames));
        const columns = kernel.takeMeters();
        expect(columns).toHaveLength(SPECTROGRAM_BINS);
        expect(columns.every(Number.isFinite)).toBe(true);
    });
});

describe('log spectrum from power', () => {
    it('reads exactly the same as reducing the levels of every bin', () => {
        let state = 9;
        const random = () => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0xffffffff;
        };
        [4096, 8192].forEach((fftSize) =>
            [SPECTRUM_FREQUENCIES, logFrequencies(SPECTROGRAM_BINS)].forEach((frequencies) => {
                // Powers from silence up to above full scale, with exact zeros among them.
                const power = Float64Array.from({ length: fftSize / 2 }, () =>
                    random() < 0.05 ? 0 : Math.pow(10, random() * 16 - 15),
                );
                const levels = Float32Array.from(power, powerToDb);
                expect(powerToLogSpectrum(power, SAMPLE_RATE, frequencies)).toEqual(
                    toLogSpectrum(levels, SAMPLE_RATE, frequencies),
                );
            }),
        );
    });
});

describe('spectrum pair', () => {
    it('reads the same as two separate mono analyzers', () => {
        const pair = new SpectrumPair(SAMPLE_RATE, SPECTRUM_BINS, 4096);
        const taps = [0, 1].map(() => {
            const tap = new SpectrumTap(SAMPLE_RATE, SPECTRUM_BINS);
            tap.setParams({ channel: 'mono', fftSize: 4096 });
            return tap;
        });
        const firstLeft = noise(0.2, 0.5, 3);
        const firstRight = sine(440, 0.2, 0.3);
        const secondLeft = sine(3000, 0.2, 0.8);
        const secondRight = noise(0.2, 0.01, 7);
        processStereo(firstLeft, firstRight, (l, r, frames) => {
            pair.writeFirst(l, r, frames);
            taps[0].process(l, r, frames);
        });
        processStereo(secondLeft, secondRight, (l, r, frames) => {
            pair.writeSecond(l, r, frames);
            taps[1].process(l, r, frames);
        });
        const [first, second] = pair.take();
        const expected = taps.map((tap) => tap.takeMeters());
        // Both round to 0.1 dB, so a value on the edge may land on either side.
        [first, second].forEach((spectrum, index) =>
            spectrum.forEach((value, bin) =>
                expect(Math.abs(value - expected[index][bin])).toBeLessThanOrEqual(0.1 + 1e-9),
            ),
        );
    });
});

describe('stereo analyzer', () => {
    function analyze(left: Float32Array, right: Float32Array) {
        const kernel = new StereoKernel(SAMPLE_RATE);
        processStereo(left, right, (l, r, frames) => kernel.process(l, r, frames));
        return kernel.takeMeters();
    }

    it('reports a mono signal as fully correlated with no width', () => {
        const signal = sine(440, 0.1, 0.5);
        const readings = analyze(signal, signal);
        expect(readings[STEREO_FIELDS.correlation]).toBeCloseTo(1, 3);
        expect(readings[STEREO_FIELDS.width]).toBeCloseTo(0, 3);
        expect(readings[STEREO_FIELDS.balance]).toBeCloseTo(0, 3);
        expect(readings[STEREO_FIELDS.peak]).toBeCloseTo(0.5, 2);
        expect(readings).toHaveLength(STEREO_FIELDS.bands + STEREO_BANDS * STEREO_BAND_FIELDS.size);
    });

    it('detects polarity problems and imbalance', () => {
        const signal = sine(440, 0.1, 0.5);
        const inverted = signal.map((value) => -value);
        expect(analyze(signal, inverted)[STEREO_FIELDS.correlation]).toBeCloseTo(-1, 3);
        const quieter = signal.map((value) => value * 0.5);
        expect(analyze(signal, quieter)[STEREO_FIELDS.balance]).toBeCloseTo(6.02, 1);
    });

    it('stays finite on silence', () => {
        const silence = new Float32Array(4800);
        expect(analyze(silence, silence).every(Number.isFinite)).toBe(true);
    });

    /** Per-band readings after playing `left`/`right` with meters taken as the worklet does. */
    function bandReadings(left: Float32Array, right: Float32Array) {
        const kernel = new StereoKernel(SAMPLE_RATE);
        let readings: number[] = [];
        for (let start = 0; start < left.length; start += 1024) {
            const end = Math.min(left.length, start + 1024);
            kernel.process(left.slice(start, end), right.slice(start, end), end - start);
            readings = kernel.takeMeters();
        }
        return Array.from({ length: STEREO_BANDS }, (_, band) => {
            const start = STEREO_FIELDS.bands + band * STEREO_BAND_FIELDS.size;
            return {
                position: readings[start + STEREO_BAND_FIELDS.position],
                level: readings[start + STEREO_BAND_FIELDS.level],
                correlation: readings[start + STEREO_BAND_FIELDS.correlation],
            };
        });
    }

    it('images mono and anti-phase content correctly in every band', () => {
        const signal = noise(1, 0.3);
        bandReadings(signal, signal).forEach((band) => {
            expect(band.correlation).toBeCloseTo(1, 3);
            expect(band.position).toBeCloseTo(0, 3);
        });
        const inverted = signal.map((value) => -value);
        bandReadings(signal, inverted).forEach((band) => {
            expect(band.correlation).toBeCloseTo(-1, 3);
        });
    });

    it('averages the low bands instead of reading noise from a single frame', () => {
        // Shared noise plus a little independent noise per channel: the same correlation in
        // every band, centered.
        const common = noise(2, 0.3, 5);
        const left = noise(2, 0.3, 1).map((value, i) => common[i] + 0.45 * value);
        const right = noise(2, 0.3, 2).map((value, i) => common[i] + 0.45 * value);
        const correlation = 1 / (1 + 0.45 ** 2);
        bandReadings(left, right).forEach((band) => {
            expect(Math.abs(band.correlation - correlation)).toBeLessThan(0.15);
            expect(Math.abs(band.position)).toBeLessThan(0.2);
        });
    });

    it('places each band by equal-power panning', () => {
        const signal = noise(1, 0.3);
        const silence = new Float32Array(signal.length);
        // A channel at tan(22.5°) of the other's level sits halfway to the louder side.
        const quieter = signal.map((value) => value * Math.tan(Math.PI / 8));
        const positionsOf = (left: Float32Array, right: Float32Array) =>
            bandReadings(left, right).map((band) => band.position);

        positionsOf(signal, silence).forEach((value) => expect(value).toBeCloseTo(-1, 3));
        positionsOf(silence, signal).forEach((value) => expect(value).toBeCloseTo(1, 3));
        positionsOf(quieter, signal).forEach((value) => expect(value).toBeCloseTo(0.5, 2));
    });

    it('reads the level of a whole band', () => {
        const signal = sine(1100, 1, 1);
        const levels = bandReadings(signal, signal).map((band) => band.level);

        // The window spreads a sine over neighboring bins, which adds up to 1.8 dB.
        expect(Math.max(...levels)).toBeGreaterThan(0);
        expect(Math.max(...levels)).toBeLessThan(2);
        expect(levels.indexOf(Math.max(...levels))).toBe(
            Math.floor((STEREO_BANDS * Math.log(1100 / 20)) / Math.log(1000)),
        );
    });

    it('follows a sudden change of the image within 0.7 s', () => {
        const signal = noise(2, 0.3);
        const change = signal.length - Math.round(0.7 * SAMPLE_RATE);
        const right = signal.map((value, i) => (i < change ? value : -value));

        bandReadings(signal, right).forEach((band) => {
            expect(band.correlation).toBeLessThan(-0.75);
        });
    });
});
