import { describe, expect, it } from 'vitest';
import { allEffects, setContinuous } from '../src/shared/chain';
import {
    createBranch,
    createEffect,
    createParallelGroup,
    type ChainItem,
    type Effect,
} from '../src/shared/effects';
import { normalizeRack } from '../src/shared/normalize';

describe('continuous history', () => {
    it('is off by default and switches for effects in branches too', () => {
        const spectrogram = createEffect('spectrogram') as Effect;
        const compressor = createEffect('compressor') as Effect;
        const chain: ChainItem[] = [
            spectrogram,
            createParallelGroup([createBranch([compressor]), createBranch()]),
        ];
        expect(allEffects(chain).some((effect) => effect.continuous)).toBe(false);

        const on = setContinuous(setContinuous(chain, compressor.id, true), spectrogram.id, true);
        expect(allEffects(on).map((effect) => effect.continuous)).toEqual([true, true]);

        const off = setContinuous(on, compressor.id, false);
        const [, offCompressor] = allEffects(off);
        expect(offCompressor).not.toHaveProperty('continuous');
        expect(allEffects(off)[0].continuous).toBe(true);
    });

    it('is kept from untrusted state only when set, and only for history displays', () => {
        const rack = normalizeRack({
            chain: [
                { type: 'loudness', continuous: true },
                { type: 'spectrogram', continuous: 'yes' },
                { type: 'leveler', continuous: false },
                { type: 'eq', continuous: true },
            ],
        });
        expect(rack.chain.map((item) => 'continuous' in item)).toEqual([true, false, false, false]);
        // Written back, the rack reads the same again.
        expect(normalizeRack(JSON.parse(JSON.stringify(rack)))).toEqual(rack);
    });
});
