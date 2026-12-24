import { describe, expect, it, vi } from 'vitest';
import { STEREO_BANDS, STEREO_BAND_FIELDS, STEREO_FIELDS } from '../src/dsp/kernels/analyzers';
import {
    STEREOIZER_MOVEMENT,
    StereoizerKernel,
    stereoizerBandCenters,
    stereoizerCurves,
    stereoizerSide,
} from '../src/dsp/kernels/stereoizer';
import {
    STEREOIZER_BANDS,
    STEREOIZER_MODES,
    createEffect,
    defaultParams,
    defaultRack,
    type StereoizerParams,
} from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';
import { logFrequencies } from '../src/shared/spectrum';
import { stereoizerLineHandle } from '../src/ui/editors/stereo/StereoizerEditor';
import { dbToY, frequencyToX } from '../src/ui/graph';
import { BLOCK, SAMPLE_RATE, db, noise, peak, processStereo, rms, sine } from './helpers';

function params(patch: Partial<StereoizerParams> = {}): StereoizerParams {
    return { ...defaultParams('stereoizer'), ...patch };
}

function run(patch: Partial<StereoizerParams>, left: Float32Array, right = left) {
    const kernel = new StereoizerKernel(SAMPLE_RATE);
    kernel.setParams(params(patch));
    const output = processStereo(left, right, (l, r, frames) => kernel.process(l, r, frames));
    return { output, kernel };
}

const sum = (a: Float32Array, b: Float32Array) => a.map((value, i) => value + b[i]);
const difference = (a: Float32Array, b: Float32Array) => a.map((value, i) => value - b[i]);

describe.each(STEREOIZER_MODES)('stereoizer in %s mode', (mode) => {
    it('makes a mono input stereo and leaves its mono sum alone', () => {
        const input = noise(1, 0.4);
        const [left, right] = run({ mode, amount: 100 }, input).output;
        expect(rms(difference(left, right), 4800)).toBeGreaterThan(0.1);
        expect(peak(difference(sum(left, right), sum(input, input)))).toBeLessThan(1e-6);
    });

    it('keeps the channels equally loud', () => {
        const [left, right] = run({ mode, amount: 100 }, noise(4, 0.4)).output;
        // Bands lean by design, so their balance rests on how the bands' widths add up.
        const tolerance = mode === 'bands' ? 3 : 0.5;
        expect(Math.abs(db(rms(left) / rms(right)))).toBeLessThan(tolerance);
    });

    it('keeps the stereo already in the input', () => {
        const left = noise(0.5, 0.4, 1);
        const right = left.map((value) => -value);
        const [outLeft, outRight] = run({ mode, amount: 100 }, left, right).output;
        expect(peak(difference(outLeft, left))).toBeLessThan(1e-6);
        expect(peak(difference(outRight, right))).toBeLessThan(1e-6);
    });

    it('passes the input at zero amount', () => {
        const input = noise(0.2, 0.4);
        const [left, right] = run({ mode, amount: 0 }, input).output;
        expect(left).toEqual(input);
        expect(right).toEqual(input);
    });

    it('moves the image without a click, and leaves the mono sum alone', () => {
        const input = sine(500, 4, 0.5);
        const settings = { mode, amount: 100, motion: 100, motionRate: 2 };
        const { output, kernel } = run(settings, input);
        const [left, right] = output;
        expect(peak(difference(sum(left, right), sum(input, input)))).toBeLessThan(1e-6);
        // The steepest step of the tone itself is 0.033; a channel can double it.
        [left, right].forEach((channel) => {
            expect(peak(difference(channel.subarray(1), channel.subarray(0, -1)))).toBeLessThan(
                0.08,
            );
        });
        // The tone leans one way and then the other, which a still image never does.
        const lean = Array.from({ length: 30 }, (_, index) => {
            const from = 9600 + index * 4800;
            return db(
                rms(left.subarray(from, from + 4800)) / rms(right.subarray(from, from + 4800)),
            );
        });
        expect(Math.max(...lean) - Math.min(...lean)).toBeGreaterThan(6);
        expect(Math.abs(kernel.takeMeters()[STEREOIZER_MOVEMENT])).toBeLessThanOrEqual(1);
    });

    it('holds the image still without movement', () => {
        const { kernel } = run({ mode, motionRate: 2 }, noise(0.5, 0.4));
        expect(kernel.takeMeters()[STEREOIZER_MOVEMENT]).toBeCloseTo(0, 10);
    });

    it('keeps the bass centered', () => {
        const [left, right] = run({ mode, amount: 100, lowCutHz: 300 }, sine(40, 1)).output;
        expect(db(rms(difference(left, right), 24000) / rms(left, 24000))).toBeLessThan(-25);
    });

    it('shows the response it has', () => {
        const patch = { mode, amount: 80 };
        [200, 700, 1300, 5000].forEach((frequency) => {
            const [left, right] = run(patch, sine(frequency, 1)).output;
            const [re, im] = stereoizerSide(params(patch), SAMPLE_RATE)(frequency)(0);
            const tone = rms(sine(frequency, 1), 24000);
            expect(rms(left, 24000) / tone).toBeCloseTo(Math.hypot(1 + re, im), 2);
            expect(rms(right, 24000) / tone).toBeCloseTo(Math.hypot(1 - re, im), 2);
        });
    });
});

describe('stereoizer', () => {
    it('leans the bands left and right in turn, never past the mid', () => {
        STEREOIZER_BANDS.forEach((bands) => {
            const side = stereoizerSide(
                params({ mode: 'bands', bands, amount: 100, lowCutHz: 20, highCutHz: 20000 }),
                SAMPLE_RATE,
            );
            stereoizerBandCenters(bands).forEach((center, index) => {
                const [re] = side(center)(0);
                expect(Math.sign(re)).toBe(index % 2 === 0 ? 1 : -1);
            });
            for (let frequency = 20; frequency < 20000; frequency *= 1.02) {
                expect(Math.hypot(...side(frequency)(0))).toBeLessThan(1.05);
            }
        });
    });

    it('changes mode and band count without a click', () => {
        const input = sine(500, 2, 0.5);
        const kernel = new StereoizerKernel(SAMPLE_RATE);
        const steps: Partial<StereoizerParams>[] = [
            { mode: 'diffuse' },
            { mode: 'bands', bands: 4 },
            { mode: 'bands', bands: 12 },
            { mode: 'delay' },
        ];
        const stepLength = Math.ceil(input.length / steps.length / BLOCK) * BLOCK;
        let position = 0;
        const [left, right] = processStereo(input, input, (l, r, frames) => {
            if (position % stepLength === 0) {
                kernel.setParams(params({ amount: 100, ...steps[position / stepLength] }));
            }
            kernel.process(l, r, frames);
            position += frames;
        });
        // The steepest step of the tone itself is 0.033; a channel can double it.
        const jumps = [left, right].map((channel) =>
            channel.subarray(1).reduce((max, v, i) => Math.max(max, Math.abs(v - channel[i])), 0),
        );
        expect(Math.max(...jumps)).toBeLessThan(0.08);
        // The last mode has taken over: a delay of 12 ms is six cycles of the tone, so the side
        // is in phase with the mid and leaves the right channel nearly silent.
        expect(rms(right, input.length - 4800)).toBeLessThan(0.25 * rms(left, input.length - 4800));
    });

    it('reads the image of its output by frequency', () => {
        const { kernel } = run({ mode: 'bands', bands: 4, amount: 100 }, noise(1, 0.4));
        const readings = kernel.takeMeters();
        expect(readings).toHaveLength(STEREOIZER_MOVEMENT + 1);
        const positions = Array.from(
            { length: STEREO_BANDS },
            (_, band) =>
                readings[
                    STEREO_FIELDS.bands +
                        band * STEREO_BAND_FIELDS.size +
                        STEREO_BAND_FIELDS.position
                ],
        );
        expect(Math.min(...positions)).toBeLessThan(-0.3);
        expect(Math.max(...positions)).toBeGreaterThan(0.3);
    });

    it('slides the bands along the spectrum as they move', () => {
        const side = stereoizerSide(params({ mode: 'bands', bands: 8 }), SAMPLE_RATE);
        const centers = stereoizerBandCenters(8);
        // Three quarters of the way to the next band up, that band's place has changed sides.
        expect(side(centers[4])(0)[0]).toBeGreaterThan(0);
        expect(side(centers[4])(1)[0]).toBeLessThan(0);
        expect(side(centers[4])(-1)[0]).toBeLessThan(0);
    });

    it('normalizes stored settings', () => {
        const rack = normalizeRack({
            ...defaultRack(),
            chain: [
                { type: 'stereoizer', params: { mode: 'magic', bands: 5, delayMs: 1e9 } },
                createEffect('stereoizer'),
            ],
        });
        const [broken, stored] = rack.chain;
        expect(broken.type === 'stereoizer' && broken.params).toEqual(params({ delayMs: 35 }));
        expect(stored.type === 'stereoizer' && stored.params).toEqual(params());
    });
});

describe('stereoizer display lines', () => {
    const lines = { amount: 50, lowCutHz: 150, highCutHz: 12000 };
    const at = (x: number, y: number) => ({ x, y, width: 600, height: 300 });

    it('drags the cuts sideways, within their ranges', () => {
        const onChange = vi.fn();
        const low = stereoizerLineHandle(at(frequencyToX(150, 600), 280), lines, onChange);
        low?.drag?.(at(frequencyToX(300, 600), 10));
        expect(onChange).toHaveBeenLastCalledWith({ lowCutHz: 300 });
        low?.drag?.(at(600, 10));
        expect(onChange).toHaveBeenLastCalledWith({ lowCutHz: 1000 });
        const high = stereoizerLineHandle(at(frequencyToX(12000, 600), 280), lines, onChange);
        high?.drag?.(at(0, 10));
        expect(onChange).toHaveBeenLastCalledWith({ highCutHz: 1000 });
    });

    it('drags the amount up and down along the most a channel gains', () => {
        const onChange = vi.fn();
        const y = (gainDb: number) => dbToY(gainDb, 300, 9);
        const amount = stereoizerLineHandle(at(300, y(db(1.5))), lines, onChange);
        expect(amount?.id).toBe('amount');
        amount?.drag?.(at(300, y(db(1.8))));
        expect(onChange).toHaveBeenLastCalledWith({ amount: 80 });
        amount?.drag?.(at(300, 0));
        expect(onChange).toHaveBeenLastCalledWith({ amount: 100 });
        amount?.drag?.(at(300, 300));
        expect(onChange).toHaveBeenLastCalledWith({ amount: 0 });
        amount?.reset?.();
        expect(onChange).toHaveBeenLastCalledWith({ amount: 50 });
    });

    it('leaves the rest of the graph alone', () => {
        expect(stereoizerLineHandle(at(300, 280), lines, vi.fn())).toBeUndefined();
    });

    it('never draws a channel above the amount', () => {
        STEREOIZER_MODES.forEach((mode) => {
            const { left, right, side } = stereoizerCurves(
                params({ mode, amount: 100, lowCutHz: 20, highCutHz: 20000 }),
                logFrequencies(383),
                SAMPLE_RATE,
            )(0.4);
            const ceiling = db(2) + 0.01;
            expect(Math.max(...left, ...right)).toBeLessThan(ceiling);
            expect(Math.max(...side)).toBeLessThan(0.01);
        });
    });
});
