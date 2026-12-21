import { describe, expect, it } from 'vitest';
import { defaultEqBand } from '../src/shared/effects';
import { bandAt } from '../src/ui/editors/eq/eqDisplay';
import { dbToY, frequencyToX } from '../src/ui/graph';

const WIDTH = 800;
const HEIGHT = 300;
const RANGE = 18;

/** Where the point of a band at `frequency` and `gainDb` is drawn. */
const pointOf = (frequency: number, gainDb: number) => ({
    x: frequencyToX(frequency, WIDTH),
    y: dbToY(gainDb, HEIGHT, RANGE),
});

describe('EQ display hit test', () => {
    const low = defaultEqBand({ id: 'low', type: 'bell', frequency: 1000, gainDb: 0 });
    const high = defaultEqBand({ id: 'high', type: 'bell', frequency: 1000, gainDb: 0 });

    it('finds the center of a point, else its ring, else nothing', () => {
        const center = pointOf(1000, 0);
        expect(bandAt(center, [low], WIDTH, HEIGHT, RANGE)).toEqual({ band: low, part: 'center' });
        const onRing = { x: center.x + 14, y: center.y };
        expect(bandAt(onRing, [low], WIDTH, HEIGHT, RANGE)).toEqual({ band: low, part: 'ring' });
        expect(bandAt({ x: center.x + 40, y: center.y }, [low], WIDTH, HEIGHT, RANGE)).toBe(
            undefined,
        );
    });

    it('takes the band drawn last where points overlap', () => {
        expect(bandAt(pointOf(1000, 0), [low, high], WIDTH, HEIGHT, RANGE)?.band).toBe(high);
    });

    it('lets a center win over an overlapping ring drawn later', () => {
        const ringOver = defaultEqBand({ id: 'ring', type: 'bell', frequency: 1000, gainDb: 0 });
        const point = pointOf(1000, 0);
        // `ringOver` sits so that `point` is on its ring, and it is drawn after `low`.
        const shifted = { ...ringOver, gainDb: 14 / (HEIGHT / 2 / RANGE) };
        expect(bandAt(point, [low, shifted], WIDTH, HEIGHT, RANGE)).toEqual({
            band: low,
            part: 'center',
        });
    });

    it('places bands without a gain on the zero line', () => {
        const cut = defaultEqBand({ id: 'cut', type: 'lowcut', frequency: 200, gainDb: 12 });
        expect(bandAt(pointOf(200, 0), [cut], WIDTH, HEIGHT, RANGE)?.part).toBe('center');
    });
});
