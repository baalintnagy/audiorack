/** The shared rack and the racks of single tabs, and which one each tab follows. */

import { defaultRack, type RackState } from '../effects';
import { normalizeRack } from '../normalize';
import { type AreaName, extensionArea, read, remove, write } from './area';

const RACK_KEY = 'rack';

const TAB_RACK_PREFIX = 'tabRack:';

const TAB_SCOPE_PREFIX = 'tabScope:';

/**
 * Which rack a tab follows: a rack of its own that lives until the tab is closed (the default,
 * started from a copy of the shared rack), or the shared rack used by every tab that opts in.
 */
export type RackScope = 'shared' | 'tab';

/** Persists one rack and reports changes made by other extension pages. */
export class RackStore {
    constructor(
        private readonly area: AreaName,
        private readonly key: string,
    ) {}

    async load(): Promise<RackState | undefined> {
        const raw = await read(this.area, this.key);
        return raw === undefined ? undefined : normalizeRack(raw);
    }

    save(rack: RackState): Promise<void> {
        return write(this.area, this.key, rack);
    }

    clear(): Promise<void> {
        return remove(this.area, this.key);
    }

    /** `listener` receives `undefined` when the rack is removed. */
    subscribe(listener: (rack: RackState | undefined) => void): () => void {
        if (!extensionArea(this.area)) {
            return () => {};
        }
        const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            const change = changes[this.key];
            if (area === this.area && change) {
                listener(
                    change.newValue === undefined ? undefined : normalizeRack(change.newValue),
                );
            }
        };
        chrome.storage.onChanged.addListener(handler);
        return () => chrome.storage.onChanged.removeListener(handler);
    }
}

export const sharedRackStore = new RackStore('local', RACK_KEY);

export function tabRackStore(tabId: number): RackStore {
    return new RackStore('session', `${TAB_RACK_PREFIX}${tabId}`);
}

export async function loadSharedRack(): Promise<RackState> {
    return (await sharedRackStore.load()) ?? defaultRack();
}

export function tabScopeKey(tabId: number): string {
    return `${TAB_SCOPE_PREFIX}${tabId}`;
}

/**
 * The rack a tab plays through. Tabs get their own rack by default: the first time a tab is
 * resolved, it receives a copy of the shared rack, unless it was switched to the shared rack.
 */
export async function resolveTabRack(
    tabId: number,
): Promise<{ rack: RackState; scope: RackScope }> {
    const store = tabRackStore(tabId);
    const own = await store.load();
    if (own) {
        return { rack: own, scope: 'tab' };
    }
    const shared = await loadSharedRack();
    if ((await read('session', tabScopeKey(tabId))) === 'shared') {
        return { rack: shared, scope: 'shared' };
    }
    await store.save(shared);
    return { rack: shared, scope: 'tab' };
}

/** Records the tab's scope; `rack` becomes the tab's own rack when switching to `tab`. */
export async function setTabScope(tabId: number, scope: RackScope, rack: RackState) {
    if (scope === 'tab') {
        await tabRackStore(tabId).save(rack);
        await remove('session', tabScopeKey(tabId));
        return;
    }
    await write('session', tabScopeKey(tabId), 'shared');
    await tabRackStore(tabId).clear();
}
