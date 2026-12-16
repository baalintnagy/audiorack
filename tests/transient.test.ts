import { describe, expect, it } from 'vitest';
import { TRANSIENT_FIELDS, TransientKernel } from '../src/dsp/kernels/transient';
import { defaultParams, type TransientParams } from '../src/shared/effects';
import { normalizeEffect } from '../src/shared/normalize';
import { SAMPLE_RATE, db, peak, processStereo, rms, sine } from './helpers';

function kernelWith(params: Partial<TransientParams>) {
    const kernel = new TransientKernel(SAMPLE_RATE);
    kernel.setParams({ ...defaultParams('transient'), ...params });
    return kernel;
}

function run(kernel: TransientKernel, input: Float32Array) {
    return processStereo(input, input, (l, r, frames) => kernel.process(l, r, frames))[0];
}

/** A tone of `frequency` that starts after silence and decays: one hit. */
function hit(frequency = 200, seconds = 0.6, decayMs = 150) {
    const tone = sine(frequency, seconds, 0.5);
    const start = Math.round(0.05 * SAMPLE_RATE);
    return tone.map((value, index) =>
        index < start ? 0 : value * Math.exp(-(index - start) / ((decayMs / 1000) * SAMPLE_RATE)),
    );
}

/** Level change in dB over a window of the hit, from `fromMs` to `toMs` after it starts. */
function change(input: Float32Array, output: Float32Array, fromMs: number, toMs: number) {
    const at = (ms: number) => Math.round((0.05 + ms / 1000) * SAMPLE_RATE);
    const window = (signal: Float32Array) => signal.subarray(at(fromMs), at(toMs));
    return db(rms(window(output)) / rms(window(input)));
}

describe('transient shaper', () => {
    it('raises the start of a hit with attack and leaves its tail alone', () => {
        const input = hit();
        const output = run(kernelWith({ attack: 100, sustain: 0 }), input);
        expect(change(input, output, 0, 8)).toBeGreaterThan(4);
        expect(Math.abs(change(input, output, 200, 400))).toBeLessThan(0.5);
    });

    it('softens the start of a hit with negative attack', () => {
        const input = hit();
        const output = run(kernelWith({ attack: -100, sustain: 0 }), input);
        expect(change(input, output, 0, 8)).toBeLessThan(-3);
    });

    it('lifts or shortens the tail with sustain', () => {
        const input = hit();
        const longer = run(kernelWith({ attack: 0, sustain: 100 }), input);
        const shorter = run(kernelWith({ attack: 0, sustain: -100 }), input);
        expect(change(input, longer, 150, 400)).toBeGreaterThan(3);
        expect(change(input, shorter, 150, 400)).toBeLessThan(-3);
    });

    it('leaves a steady tone unchanged', () => {
        const input = sine(440, 1);
        const output = run(kernelWith({ attack: 100, sustain: 100 }), input);
        const settled = Math.round(0.5 * SAMPLE_RATE);
        expect(Math.abs(db(rms(output, settled) / rms(input, settled)))).toBeLessThan(0.2);
    });

    it('ignores hits below the focus frequency', () => {
        const input = hit(60);
        const focused = run(kernelWith({ attack: 100, focusHz: 2000 }), input);
        const open = run(kernelWith({ attack: 100, focusHz: 20 }), input);
        expect(change(input, focused, 0, 8)).toBeLessThan(change(input, open, 0, 8) - 2);
    });

    it('is transparent at zero mix', () => {
        const input = hit();
        const output = run(kernelWith({ attack: 100, sustain: -100, mix: 0 }), input);
        const difference = output.reduce(
            (max, value, index) => Math.max(max, Math.abs(value - input[index])),
            0,
        );
        expect(difference).toBeLessThan(1e-6);
    });

    it('keeps boosted peaks below full scale with the clipper', () => {
        const input = sine(200, 0.3, 0.9);
        const output = run(kernelWith({ attack: 0, outputDb: 12, clip: true }), input);
        expect(peak(output)).toBeLessThanOrEqual(1);
        expect(peak(output)).toBeGreaterThan(0.9);
    });

    it('reports its levels and the gains it applied', () => {
        const kernel = kernelWith({ attack: 100, sustain: -100 });
        run(kernel, hit());
        const readings = kernel.takeMeters();
        expect(readings[TRANSIENT_FIELDS.input]).toBeCloseTo(0.5, 1);
        expect(readings[TRANSIENT_FIELDS.attack]).toBeGreaterThan(3);
        expect(readings[TRANSIENT_FIELDS.sustain]).toBeLessThan(-3);
        expect(kernel.takeMeters()[TRANSIENT_FIELDS.attack]).toBe(0);
    });

    it('normalizes stored settings into range', () => {
        const effect = normalizeEffect({
            type: 'transient',
            params: { attack: 400, speedMs: 0, clip: 'yes' },
        });
        expect(effect?.type === 'transient' && effect.params).toMatchObject({
            attack: 100,
            speedMs: 1,
            clip: false,
            sustain: 0,
        });
    });
});
