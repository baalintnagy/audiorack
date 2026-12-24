/** Whether the interface shows its hints: one choice for every rack window. */

import { extensionArea, read, write } from './area';

const HINTS_KEY = 'hints';

/** Hints are on unless they were turned off. */
function normalizeHints(raw: unknown): boolean {
    return raw !== false;
}

export const hintsStore = {
    async load(): Promise<boolean> {
        return normalizeHints(await read('local', HINTS_KEY));
    },
    save(enabled: boolean): Promise<void> {
        return write('local', HINTS_KEY, enabled);
    },
    /** Reports a change made in another rack window. */
    subscribe(listener: (enabled: boolean) => void): () => void {
        if (!extensionArea('local')) {
            return () => {};
        }
        const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            const change = changes[HINTS_KEY];
            if (area === 'local' && change) {
                listener(normalizeHints(change.newValue));
            }
        };
        chrome.storage.onChanged.addListener(handler);
        return () => chrome.storage.onChanged.removeListener(handler);
    },
};
