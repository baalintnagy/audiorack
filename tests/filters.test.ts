import { describe, expect, it } from 'vitest';
import {
    Biquad,
    BiquadCascade,
    biquadCoefficients,
    biquadMagnitude,
    butterworthQs,
    cascadeMagnitude,
    cutFilterCoefficients,
} from '../src/dsp/biquad';
import { LinkwitzRiley, MultibandSplitter } from '../src/dsp/crossover';
import { eqResponseDb } from '../src/dsp/eq';
import { FILTER_READINGS, FilterKernel, filterCoefficients } from '../src/dsp/kernels/filter';
import { defaultEqBand, defaultParams, type FilterParams } from '../src/shared/effects';
import { SAMPLE_RATE, db, noise, processStereo, rms, sine } from './helpers';

describe('biquad sections', () => {
    it('matches the cookbook responses at the corner and center frequencies', () => {
        const lowpass = biquadCoefficients('lowpass', 1000, Math.SQRT1_2, 0, SAMPLE_RATE);
        expect(db(biquadMagnitude(lowpass, 1000, SAMPLE_RATE))).toBeCloseTo(-3.01, 1);
        expect(db(biquadMagnitude(lowpass, 20, SAMPLE_RATE))).toBeCloseTo(0, 2);
        const bell = biquadCoefficients('peaking', 2000, 1, 6, SAMPLE_RATE);
        expect(db(biquadMagnitude(bell, 2000, SAMPLE_RATE))).toBeCloseTo(6, 3);
        const shelf = biquadCoefficients('lowshelf', 200, Math.SQRT1_2, -9, SAMPLE_RATE);
        expect(db(biquadMagnitude(shelf, 20, SAMPLE_RATE))).toBeCloseTo(-9, 0);
        expect(db(biquadMagnitude(shelf, 10000, SAMPLE_RATE))).toBeCloseTo(0, 1);
    });

    it('produces Butterworth section Qs', () => {
        expect(butterworthQs(2)[0]).toBeCloseTo(Math.SQRT1_2, 5);
        const [first, second] = butterworthQs(4);
        expect(first).toBeCloseTo(0.541, 3);
        expect(second).toBeCloseTo(1.307, 3);
    });

    it('keeps steep cut filters at -3 dB at the corner frequency', () => {
        SLOPES_TO_TEST.forEach((slope) => {
            const sections = cutFilterCoefficients('highpass', 500, slope, 1, SAMPLE_RATE);
            expect(sections).toHaveLength(slope / 12);
            expect(db(cascadeMagnitude(sections, 500, SAMPLE_RATE))).toBeCloseTo(-3.01, 1);
            const octaveBelow = db(cascadeMagnitude(sections, 250, SAMPLE_RATE));
            expect(octaveBelow).toBeLessThan(-slope + 4);
        });
    });

    it('filters a signal in the time domain like its magnitude response predicts', () => {
        const filter = new Biquad();
        filter.setCoefficients(biquadCoefficients('lowpass', 1000, Math.SQRT1_2, 0, SAMPLE_RATE));
        const signal = sine(4000, 0.5);
        filter.process(signal, signal.length, 0);
        const expected = biquadMagnitude(filter.coefficients, 4000, SAMPLE_RATE) * 0.5;
        expect(rms(signal, 4800) * Math.SQRT2).toBeCloseTo(expected, 2);
    });

    it('combines EQ band responses', () => {
        const bands = [
            defaultEqBand({ frequency: 100, gainDb: 6 }),
            defaultEqBand({ frequency: 100, gainDb: 3 }),
        ];
        const [response] = eqResponseDb(bands, [100], SAMPLE_RATE);
        expect(response).toBeCloseTo(9, 2);
        const disabled = eqResponseDb([{ ...bands[0], enabled: false }], [100], SAMPLE_RATE);
        expect(disabled[0]).toBeCloseTo(0, 5);
    });
});

const SLOPES_TO_TEST = [12, 24, 36, 48];

describe('Linkwitz-Riley band splitting', () => {
    it('recombines four bands with a flat magnitude', () => {
        [60, 150, 700, 1500, 4000, 6000, 12000].forEach((frequency) => {
            const splitter = new MultibandSplitter();
            splitter.setCrossovers([150, 1500, 6000], SAMPLE_RATE);
            const input = sine(frequency, 0.4);
            const bands = Array.from({ length: 4 }, () => new Float32Array(128));
            const output = new Float32Array(input.length);
            for (let start = 0; start < input.length; start += 128) {
                bands[0].set(input.subarray(start, start + 128));
                splitter.split(bands, 128, 0);
                for (let i = 0; i < 128; i++) {
                    output[start + i] = bands.reduce((sum, band) => sum + band[i], 0);
                }
            }
            expect(db(rms(output, 9600) / rms(input, 9600))).toBeCloseTo(0, 1);
        });
    });

    it('gives each band the phase of the crossovers above it, on both channels', () => {
        const crossovers = [150, 1500, 6000];
        [0, 1].forEach((channel) => {
            const splitter = new MultibandSplitter();
            splitter.setCrossovers(crossovers, SAMPLE_RATE);
            const [own, ...above] = crossovers.map((frequency) => {
                const crossover = new LinkwitzRiley();
                crossover.setFrequency(frequency, SAMPLE_RATE);
                return crossover;
            });
            const input = noise(0.2, 0.5);
            const bands = Array.from({ length: 4 }, () => new Float32Array(128));
            const expected = new Float32Array(128);
            const high = new Float32Array(128);
            let error = 0;
            for (let start = 0; start < input.length; start += 128) {
                const block = input.subarray(start, start + 128);
                bands[0].set(block);
                splitter.split(bands, 128, channel);
                own.split(block, expected, high, 128, channel);
                // Splitting and adding again leaves only the crossover's phase.
                above.forEach((crossover) => {
                    crossover.split(expected.slice(), expected, high, 128, channel);
                    high.forEach((value, i) => (expected[i] += value));
                });
                expected.forEach((value, i) => {
                    error = Math.max(error, Math.abs(value - bands[0][i]));
                });
            }
            expect(error).toBeLessThan(1e-6);
        });
    });

    it('keeps a low note smooth while a crossover above it is dragged', () => {
        const splitter = new MultibandSplitter();
        const input = sine(100, 1);
        const bands = Array.from({ length: 4 }, () => new Float32Array(128));
        const output = new Float32Array(input.length);
        for (let start = 0; start < input.length; start += 128) {
            const step = Math.floor(start / 1408);
            const top = 1500 * Math.pow(8, 0.5 + 0.5 * Math.sin(step / 6));
            splitter.setCrossovers([120, 1000, top], SAMPLE_RATE);
            bands[0].set(input.subarray(start, start + 128));
            splitter.split(bands, 128, 0);
            for (let i = 0; i < 128; i++) {
                output[start + i] = bands.reduce((sum, band) => sum + band[i], 0);
            }
        }
        // The third difference all but removes the note and leaves jumps.
        const jump = output
            .subarray(9600)
            .reduce(
                (max, value, i, o) =>
                    i < 3
                        ? max
                        : Math.max(max, Math.abs(value - 3 * o[i - 1] + 3 * o[i - 2] - o[i - 3])),
                0,
            );
        expect(db(jump)).toBeLessThan(-45);
    });
});

describe('filter', () => {
    function filter(params: Partial<FilterParams>) {
        const kernel = new FilterKernel(SAMPLE_RATE);
        kernel.setParams({ ...defaultParams('filter'), ...params });
        return kernel;
    }

    it('matches its cascade exactly while the cutoff holds still', () => {
        const params: FilterParams = {
            ...defaultParams('filter'),
            mode: 'lowpass',
            cutoff: 800,
            slope: 24,
            lfoDepth: 0,
            driveDb: 0,
            mix: 100,
        };
        const kernel = filter(params);
        const signal = noise(0.1, 0.5);
        const [left] = processStereo(signal, signal, (l, r, frames) =>
            kernel.process(l, r, frames),
        );
        const reference = new BiquadCascade();
        reference.setCoefficients(filterCoefficients(params, 800, SAMPLE_RATE));
        const expected = Float32Array.from(signal);
        reference.process(expected, expected.length, 0);
        left.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 6));
    });

    it('designs the filter again when the mode changes at the same cutoff', () => {
        const kernel = filter({ mode: 'lowpass', cutoff: 1000, lfoDepth: 0, mix: 100 });
        const low = sine(100, 0.2, 0.5);
        const run = () =>
            processStereo(low, low, (l, r, frames) => kernel.process(l, r, frames))[0];
        expect(db(rms(run(), 2000) / rms(low, 2000))).toBeGreaterThan(-1);
        kernel.setParams({
            ...defaultParams('filter'),
            mode: 'highpass',
            cutoff: 1000,
            lfoDepth: 0,
            mix: 100,
        });
        expect(db(rms(run(), 2000) / rms(low, 2000))).toBeLessThan(-30);
    });

    it('follows the LFO', () => {
        const kernel = filter({ cutoff: 1000, lfoDepth: 1, lfoRate: 5 });
        const signal = noise(0.05, 0.5);
        const cutoffs = new Set<number>();
        processStereo(signal, signal, (l, r, frames) => {
            kernel.process(l, r, frames);
            cutoffs.add(kernel.takeMeters()[0]);
        });
        expect(cutoffs.size).toBeGreaterThan(10);
    });

    it('reports the LFO phase and the level it leaves at the cutoff', () => {
        const kernel = filter({ mode: 'lowpass', cutoff: 1000, lfoDepth: 1, lfoRate: 2 });
        const atCutoff = sine(1000, 0.25, 0.5);
        processStereo(atCutoff, atCutoff, (l, r, frames) => kernel.process(l, r, frames));
        const [, phase, level] = kernel.takeMeters();
        expect(phase).toBeCloseTo(0.5, 1);
        expect(level).toBeGreaterThan(0.05);
        const far = sine(8000, 0.25, 0.5);
        processStereo(far, far, (l, r, frames) => kernel.process(l, r, frames));
        expect(kernel.takeMeters()[FILTER_READINGS.atCutoff]).toBeLessThan(level / 4);
    });
});
