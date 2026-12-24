import { describe, expect, it } from 'vitest';
import { SPECS } from '../src/shared/effects';
import { formatValue, shortTabTitle } from '../src/ui/format';

describe('shortTabTitle', () => {
    it('drops unread counts and trailing site names', () => {
        expect(shortTabTitle('(3) Lofi beats to relax - YouTube')).toBe('Lofi beats to relax');
        expect(shortTabTitle('Daily Mix 1 | Spotify')).toBe('Daily Mix 1');
        expect(shortTabTitle('Track – Artist – SoundCloud')).toBe('Track');
    });

    it('keeps titles it cannot shorten', () => {
        expect(shortTabTitle('Radio Paradise')).toBe('Radio Paradise');
        expect(shortTabTitle('A-ha - Take On Me')).toBe('A-ha');
        expect(shortTabTitle('TV - Live stream')).toBe('TV - Live stream');
        expect(shortTabTitle('')).toBe('');
    });
});

describe('formatValue', () => {
    it('shows slow rates with all their decimals, and other frequencies briefly', () => {
        expect(formatValue(SPECS.stereoizerMotionRate, 0.15)).toBe('0.15 Hz');
        expect(formatValue(SPECS.stereoizerMotionRate, 1.5)).toBe('1.5 Hz');
        expect(formatValue(SPECS.stereoizerLowCut, 150)).toBe('150 Hz');
        expect(formatValue(SPECS.wetHighCut, 12000)).toBe('12.0 kHz');
    });
});
