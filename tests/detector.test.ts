import { describe, expect, it } from 'vitest';
import { DetectorFilter } from '../src/dsp/detector';
import { createKernel } from '../src/dsp/kernels';
import { SPECS, defaultParams, type EffectParamsMap } from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';
import { SAMPLE_RATE, db, processStereo, rms, sine } from './helpers';

type Detecting = 'compressor' | 'gate';

const SETTLED = 24000;

/** The settled level change in dB of a tone sent through an effect. */
function change<T extends Detecting>(
    type: T,
    params: Partial<EffectParamsMap[T]>,
    frequency: number,
): number {
    const kernel = createKernel(type, SAMPLE_RATE);
    kernel.setParams({ ...defaultParams(type), ...params });
    const input = sine(frequency, 1, 0.5);
    const [output] = processStereo(input, input, (l, r, frames) => kernel.process(l, r, frames));
    return db(rms(output, SETTLED) / rms(input, SETTLED));
}

function filterLevel(sidechainHpHz: number, sidechainLpHz: number, frequency: number): number {
    const filter = new DetectorFilter(SAMPLE_RATE);
    filter.setParams({ sidechainHpHz, sidechainLpHz });
    const input = sine(frequency, 1);
    const output = input.map((x) => filter.tick(x, 0));
    return db(rms(output, SETTLED) / rms(input, SETTLED));
}

describe('detector filter', () => {
    it('leaves the signal untouched at the ends of both ranges', () => {
        const filter = new DetectorFilter(SAMPLE_RATE);
        filter.setParams({
            sidechainHpHz: SPECS.sidechainHpHz.min,
            sidechainLpHz: SPECS.sidechainLpHz.max,
        });
        const input = sine(1000, 0.05);
        expect(input.map((x) => filter.tick(x, 0))).toEqual(input);
    });

    it('cuts 3 dB at either corner and passes the range between them', () => {
        expect(filterLevel(100, 20000, 100)).toBeCloseTo(-3, 1);
        expect(filterLevel(20, 2000, 2000)).toBeCloseTo(-3, 1);
        expect(filterLevel(50, 5000, 500)).toBeCloseTo(0, 1);
    });

    it('lets only the lows drive the compressor below a high cut', () => {
        const settings = { thresholdDb: -24, ratio: 10, autoMakeup: false };
        const keyed = { ...settings, sidechainLpHz: 120 };
        expect(change('compressor', settings, 3000)).toBeLessThan(-10);
        expect(change('compressor', keyed, 3000)).toBeCloseTo(0, 2);
        expect(change('compressor', keyed, 50)).toBeLessThan(-10);
    });

    it('lets only the lows open the gate below a high cut', () => {
        const settings = { thresholdDb: -30, rangeDb: 40 };
        const keyed = { ...settings, sidechainLpHz: 120 };
        expect(change('gate', settings, 3000)).toBeCloseTo(0, 1);
        expect(change('gate', keyed, 3000)).toBeLessThan(-35);
        expect(change('gate', keyed, 50)).toBeCloseTo(0, 1);
    });

    it.each(['compressor', 'gate'] as const)('keeps the high cut off in a stored %s', (type) => {
        const { sidechainLpHz: _, ...stored } = defaultParams(type);
        const rack = normalizeRack({ chain: [{ type, id: 'a', params: stored }] });
        expect(rack.chain[0]).toMatchObject({ params: { sidechainLpHz: 20000 } });
    });
});
