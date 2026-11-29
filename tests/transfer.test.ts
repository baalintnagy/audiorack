import { describe, expect, it } from 'vitest';
import { transferScale, transferTop } from '../src/ui/display/transfer';

describe('transfer curve scale', () => {
    it('runs both axes from the bottom left to 0 dB at the top right by default', () => {
        const scale = transferScale(-60, 300, 300);
        expect(scale.toX(-60)).toBe(0);
        expect(scale.toX(0)).toBe(300);
        expect(scale.toY(-60)).toBe(300);
        expect(scale.toY(0)).toBe(0);
    });

    it('raises the output axis by its top, keeping the span and reading back the same', () => {
        const scale = transferScale(-60, 300, 300, 12);
        expect(scale.toY(12)).toBe(0);
        expect(scale.toY(-48)).toBe(300);
        expect(scale.toY(0)).toBe(60);
        [-40, -12, 0, 6].forEach((db) => expect(scale.yToDb(scale.toY(db))).toBeCloseTo(db, 9));
        // The input axis does not move.
        expect(scale.toX(0)).toBe(300);
    });

    it('raises the top in whole steps, only when the curve goes above full scale', () => {
        expect(transferTop(-3)).toBe(0);
        expect(transferTop(0)).toBe(0);
        expect(transferTop(0.5)).toBe(6);
        expect(transferTop(6)).toBe(6);
        expect(transferTop(13)).toBe(18);
    });
});
