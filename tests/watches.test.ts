import { describe, expect, it } from 'vitest';
import { Watches } from '../src/engine/watches';

describe('watches', () => {
    it('measure the union of what every view shows', () => {
        const watches = new Watches<string>();
        expect(watches.active).toBe(false);
        // A side panel with two pinned effects, and an effect's own window.
        watches.set('panel', ['eq', 'spectrum']);
        watches.set('window', ['spectrum', 'compressor']);
        expect(watches.active).toBe(true);
        expect(watches.union().sort()).toEqual(['compressor', 'eq', 'spectrum']);
        watches.delete('window');
        expect(watches.union().sort()).toEqual(['eq', 'spectrum']);
    });

    it('count a view that shows nothing yet as listening', () => {
        const watches = new Watches<string>();
        watches.set('popup');
        expect(watches.active).toBe(true);
        expect(watches.union()).toEqual([]);
        watches.delete('popup');
        expect(watches.active).toBe(false);
    });
});
