import { describe, expect, it } from 'vitest';
import { MIN_BAND_GAP_OCTAVES, placeNewBand } from '../src/ui/editors/eq/eqPlacement';

const octaves = (a: number, b: number) => Math.abs(Math.log2(a / b));

describe('new band placement', () => {
    it('takes the frequency last worked on when it is clear of the bands', () => {
        expect(placeNewBand(1000, [100, 8000])).toBe(1000);
        expect(placeNewBand(1234, [])).toBe(1230);
    });

    it('moves the least it can to stay half an octave from every band', () => {
        const bands = [1000, 1300];
        const placed = placeNewBand(1000, bands);
        bands.forEach((band) => {
            expect(octaves(placed, band)).toBeGreaterThanOrEqual(MIN_BAND_GAP_OCTAVES - 0.01);
        });
        expect(octaves(placed, 1000)).toBeLessThanOrEqual(1);
    });

    it('stays within the audible range and finds the widest gap when crowded', () => {
        expect(placeNewBand(20000, [])).toBeLessThanOrEqual(18000);
        expect(placeNewBand(5, [])).toBeGreaterThanOrEqual(25);
        const crowded = Array.from({ length: 20 }, (_, index) => 25 * 2 ** (index / 2));
        const placed = placeNewBand(1000, crowded);
        expect(placed).toBeGreaterThanOrEqual(25);
        expect(placed).toBeLessThanOrEqual(18000);
    });
});
