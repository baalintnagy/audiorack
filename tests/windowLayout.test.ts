import { describe, expect, it } from 'vitest';
import { nextLayout } from '../src/ui/useWindowLayout';

describe('window layout', () => {
    it('cycles through the layouts a window offers', () => {
        const layouts = ['single', 'stacked', 'row'] as const;
        expect(nextLayout('single', layouts)).toBe('stacked');
        expect(nextLayout('stacked', layouts)).toBe('row');
        expect(nextLayout('row', layouts)).toBe('single');
    });

    it('skips a layout the window does not offer', () => {
        expect(nextLayout('stacked', ['single', 'stacked'])).toBe('single');
        expect(nextLayout('row', ['single', 'stacked'])).toBe('single');
    });

    it('keeps the layout when there is nothing to switch to', () => {
        expect(nextLayout('stacked', [])).toBe('stacked');
    });
});
