import { describe, expect, it } from 'vitest';
import { createEffect, defaultRack } from '../src/shared/effects';
import { rackFileName, rackFileText, readRackFile } from '../src/shared/rackFile';

function rackOfThree() {
    const rack = defaultRack();
    rack.chain = [createEffect('eq'), createEffect('compressor'), createEffect('limiter')];
    return rack;
}

describe('rack files', () => {
    it('reads back the rack, pins and custom order it was saved with', () => {
        const rack = rackOfThree();
        const [eq, compressor, limiter] = rack.chain.map((item) => item.id);
        const text = rackFileText(rack, { pins: [eq, limiter], order: [limiter, eq, compressor] });
        const loaded = readRackFile(text, 'Night.audiorack.json');
        expect(loaded.rack.chain.map((item) => item.id)).toEqual([eq, compressor, limiter]);
        expect(loaded.pins).toEqual([eq, limiter]);
        expect(loaded.order).toEqual([limiter, eq, compressor]);
        expect(loaded.name).toBe('Night');
    });

    it('leaves empty pins and order out of the file', () => {
        const text = rackFileText(rackOfThree(), { pins: [], order: [] });
        expect(JSON.parse(text)).not.toHaveProperty('pins');
        expect(JSON.parse(text)).not.toHaveProperty('order');
    });

    it('drops pins of items not in the rack, and an order that is the chain order', () => {
        const rack = rackOfThree();
        const ids = rack.chain.map((item) => item.id);
        const text = JSON.stringify({ ...rack, pins: ['gone', ids[1]], order: ids });
        const loaded = readRackFile(text, 'plain.json');
        expect(loaded.pins).toEqual([ids[1]]);
        expect(loaded.order).toEqual([]);
        expect(loaded.name).toBe('plain');
    });

    it('repairs a file that is JSON but not a rack, and refuses one that is not JSON', () => {
        expect(readRackFile('{"chain": "nonsense"}', 'odd.json').rack.chain).toEqual([]);
        expect(() => readRackFile('not json', 'bad.json')).toThrow();
    });

    it('names the file after the preset, safe for any file system', () => {
        expect(rackFileName('Night Mode / v2')).toBe('Night_Mode_v2.audiorack.json');
        expect(rackFileName('')).toBe('audiorack.audiorack.json');
    });
});
