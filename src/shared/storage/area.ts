/** Reading and writing storage: the extension's own areas, or the page's web storage outside it. */

/** `local` persists across browser restarts; `session` is cleared when the browser closes. */
export type AreaName = 'local' | 'session';

export function extensionArea(area: AreaName): chrome.storage.StorageArea | undefined {
    return typeof chrome === 'undefined' ? undefined : chrome.storage?.[area];
}

function webStorage(area: AreaName): Storage {
    return area === 'local' ? localStorage : sessionStorage;
}

export async function read(area: AreaName, key: string): Promise<unknown> {
    const storage = extensionArea(area);
    if (storage) {
        const result = await storage.get(key);
        return result[key];
    }
    try {
        const value = webStorage(area).getItem(`audiorack:${key}`);
        return value === null ? undefined : JSON.parse(value);
    } catch {
        // Storage that cannot be read, or a value that is not JSON, reads as unset: callers then
        // fall back to their defaults.
        return undefined;
    }
}

export async function write(area: AreaName, key: string, value: unknown): Promise<void> {
    const storage = extensionArea(area);
    if (storage) {
        await storage.set({ [key]: value });
        return;
    }
    try {
        webStorage(area).setItem(`audiorack:${key}`, JSON.stringify(value));
    } catch {
        /* Storage is optional outside the extension. */
    }
}

export async function remove(area: AreaName, key: string): Promise<void> {
    const storage = extensionArea(area);
    if (storage) {
        await storage.remove(key);
        return;
    }
    try {
        webStorage(area).removeItem(`audiorack:${key}`);
    } catch {
        /* Storage is optional outside the extension. */
    }
}
