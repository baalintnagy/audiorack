import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EFFECT_TYPES, SPECS } from '../src/shared/effects';
import {
    EFFECT_DISPLAY,
    EFFECT_OVERVIEW,
    describe as describeInfo,
    specInfoKey,
} from '../src/ui/hints/info';

describe('hint stories', () => {
    it('tells every effect with an overview and a display', () => {
        for (const type of EFFECT_TYPES) {
            expect(describeInfo(EFFECT_OVERVIEW, type)?.text).toBeTruthy();
            expect(describeInfo(EFFECT_DISPLAY, type)?.text).toBeTruthy();
        }
    });

    it('offers demos for what changes the sound, not for analyzers or the page', () => {
        expect(describeInfo(EFFECT_OVERVIEW, 'saturator')?.demo).toBe(true);
        expect(describeInfo('satDriveDb', 'saturator')?.demo).toBe(true);
        expect(describeInfo('oversampling', 'saturator')?.demo).toBe(true);
        expect(describeInfo(EFFECT_DISPLAY, 'saturator')?.demo).toBe(false);
        expect(describeInfo(EFFECT_OVERVIEW, 'spectrum')?.demo).toBe(false);
        expect(describeInfo('smoothing', 'spectrum')?.demo).toBe(false);
        expect(describeInfo('bypassAll', undefined)?.demo).toBe(false);
        expect(describeInfo('pan', 'parallel')?.demo).toBe(false);
    });

    it("prefers an effect's own words to those its parameter shares", () => {
        const shared = describeInfo('frequency', 'eq')?.text;
        const delay = describeInfo('frequency', 'delay')?.text;
        expect(shared).toBeTruthy();
        expect(delay).toBeTruthy();
        expect(delay).not.toBe(shared);
    });

    it("tells a group's own version of a key before the general one", () => {
        expect(describeInfo(EFFECT_DISPLAY, 'bandsplit')?.text).not.toBe(
            describeInfo(EFFECT_DISPLAY, 'parallel')?.text,
        );
        expect(describeInfo(EFFECT_OVERVIEW, 'parallel')?.text).toBeTruthy();
    });

    it('has no story for an unknown key', () => {
        expect(describeInfo('noSuchControl', 'eq')).toBeUndefined();
        expect(describeInfo('noSuchControl', undefined)).toBeUndefined();
    });

    it("finds a knob's story by the spec it is given, not by a copy of it", () => {
        expect(specInfoKey(SPECS.ratio)).toBe('ratio');
        expect(specInfoKey({ ...SPECS.ratio })).toBeUndefined();
    });

    it('tells a story for every info key the interface uses', () => {
        const subjects = [undefined, 'parallel', 'bandsplit', ...EFFECT_TYPES];
        const keys = sourceFiles(join(__dirname, '../src/ui')).flatMap((file) =>
            [...readFileSync(file, 'utf8').matchAll(/(?:data-info|\binfo)="(\w+)"/g)].map(
                (match) => match[1],
            ),
        );
        expect(keys.length).toBeGreaterThan(50);
        const untold = keys.filter((key) =>
            subjects.every((subject) => describeInfo(key, subject) === undefined),
        );
        expect(untold).toEqual([]);
    });
});

function sourceFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            return sourceFiles(path);
        }
        return entry.name.endsWith('.tsx') ? [path] : [];
    });
}
