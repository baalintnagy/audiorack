import { describe, expect, it } from 'vitest';
import { matchesSearch } from '../src/shared/search';

describe('menu search', () => {
    it('matches every word typed, in any order, in the name or the description', () => {
        expect(matchesSearch('voice', 'Voice Clarity', 'Presence for speech')).toBe(true);
        expect(matchesSearch('speech clar', 'Voice Clarity', 'Presence for speech')).toBe(true);
        expect(matchesSearch('voice bass', 'Voice Clarity', 'Presence for speech')).toBe(false);
    });

    it('ignores case, accents and punctuation', () => {
        expect(matchesSearch('CAFE', 'Café night')).toBe(true);
        expect(matchesSearch('élan', 'Elan')).toBe(true);
        expect(matchesSearch('lofi radio', 'Lo-Fi Radio')).toBe(true);
        expect(matchesSearch('lo-fi', 'Lo-Fi Radio')).toBe(true);
    });

    it('matches everything when nothing is typed', () => {
        expect(matchesSearch('', 'Anything')).toBe(true);
        expect(matchesSearch('   ', 'Anything')).toBe(true);
    });
});
