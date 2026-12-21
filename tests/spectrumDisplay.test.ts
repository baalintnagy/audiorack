import { describe, expect, it } from 'vitest';
import { noteName, tilted } from '../src/ui/display/spectrum';

describe('spectrum readouts', () => {
    it('names the nearest note and how many cents it lies off', () => {
        expect(noteName(440)).toBe('A4');
        expect(noteName(261.63)).toBe('C4');
        expect(noteName(445)).toBe('A4 +20c');
        expect(noteName(435)).toBe('A4 -20c');
    });

    it('tilts levels around 1 kHz by the dB per octave given', () => {
        expect(tilted(-20, 1000, 3)).toBe(-20);
        expect(tilted(-20, 2000, 3)).toBeCloseTo(-17);
        expect(tilted(-20, 500, 3)).toBeCloseTo(-23);
    });
});
