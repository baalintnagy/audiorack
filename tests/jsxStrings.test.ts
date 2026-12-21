import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every `.tsx` file under `dir`. */
function tsxFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            return tsxFiles(path);
        }
        return entry.name.endsWith('.tsx') ? [path] : [];
    });
}

describe('JSX strings', () => {
    // JSX attribute strings keep escapes as they are, so a hint would show a literal \n.
    it('break lines in attributes only inside JavaScript strings', () => {
        const offenders = tsxFiles('src').flatMap((file) =>
            readFileSync(file, 'utf8')
                .split('\n')
                .flatMap((line, index) =>
                    /\s[\w-]+="[^"]*\\n[^"]*"/.test(line) ? [`${file}:${index + 1}`] : [],
                ),
        );
        expect(offenders).toEqual([]);
    });
});
