import { describe, expect, it } from 'vitest';
import { logFrequencies, SILENCE_DB, SPECTRUM_BINS } from '../src/shared/spectrum';
import { changedLevels, pixelFrequencies, spectrumGlow, throughCurve } from '../src/ui/graph';

/** A canvas context that only records the color stops of its gradients. */
function recorder() {
    const stops: { at: number; alpha: number }[] = [];
    const ctx = {
        createLinearGradient: () => ({
            addColorStop: (at: number, color: string) =>
                stops.push({ at, alpha: Number(/([\d.]+)%/.exec(color)![1]) }),
        }),
    };
    return { stops, ctx: ctx as unknown as CanvasRenderingContext2D };
}

describe('spectrum glow', () => {
    it('is lit where the sound is and dim elsewhere', () => {
        const { ctx, stops } = recorder();
        const levels = Array.from({ length: SPECTRUM_BINS }, (_, bin) =>
            bin < SPECTRUM_BINS / 2 ? -20 : SILENCE_DB,
        );
        spectrumGlow(ctx, levels, 400, '#ffffff', { base: 0.1, reach: 0.5 });
        expect(
            Math.min(...stops.filter(({ at }) => at < 0.45).map((s) => s.alpha)),
        ).toBeGreaterThan(25);
        expect(new Set(stops.filter(({ at }) => at > 0.55).map((s) => s.alpha))).toEqual(
            new Set([10]),
        );
    });

    it('is evenly dim without a spectrum', () => {
        expect(spectrumGlow(recorder().ctx, undefined, 400, '#ffffff', { base: 0.1 })).toBe(
            'rgb(255 255 255 / 10%)',
        );
    });

    it('takes the louder of input and output, or the only one measured', () => {
        expect(changedLevels({ pre: [-10, -60], post: [-40, -20] })).toEqual([-10, -20]);
        expect(changedLevels({ post: [-40] })).toEqual([-40]);
        expect(changedLevels(undefined)).toBeUndefined();
    });

    it('raises each bin by the curve at its own frequency', () => {
        const flat = Array.from({ length: SPECTRUM_BINS }, () => 0);
        const octaves = (frequencies: Float32Array) => frequencies.map((f) => Math.log2(f / 1000));
        const raised = throughCurve(flat, octaves(pixelFrequencies(900)))!;
        const expected = octaves(logFrequencies(SPECTRUM_BINS));
        raised.forEach((level, bin) => expect(Math.abs(level - expected[bin])).toBeLessThan(0.03));
    });
});
