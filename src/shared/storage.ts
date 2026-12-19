import { arrangePanels, isCustomPanelOrder, panelOrder } from './chain';
import { defaultRack, type RackState } from './effects';
import { isRecord } from './guards';
import { MAX_CHAIN_LENGTH, MAX_PARALLEL_GROUPS, normalizeRack } from './normalize';
import { MAX_PRESET_NAME } from './presets';

const RACK_KEY = 'rack';
const TAB_RACK_PREFIX = 'tabRack:';
const TAB_SCOPE_PREFIX = 'tabScope:';
const PANEL_PINS_PREFIX = 'panelPins:';
const PANEL_ORDER_PREFIX = 'panelOrder:';
const PRESETS_KEY = 'userPresets';
/** The stack last copied in any rack window, ready to paste into any other. */
const COPIED_STACK_KEY = 'copiedStack';
/** How rack windows outside the side panel lay out their panels; see {@link WindowLayout}. */
const WINDOW_LAYOUT_KEY = 'windowLayout';
/** The tabs being processed, kept in `chrome.storage.session` by the background worker. */
export const SESSIONS_KEY = 'sessions';

/**
 * Which rack a tab follows: a rack of its own that lives until the tab is closed (the default,
 * started from a copy of the shared rack), or the shared rack used by every tab that opts in.
 */
export type RackScope = 'shared' | 'tab';

export interface UserPreset {
    name: string;
    rack: RackState;
    /** Items of `rack` pinned open in the side panel when the preset was saved. */
    pins?: string[];
    /** The side panel's custom panel order when the preset was saved; absent for chain order. */
    order?: string[];
}

/** `local` persists across browser restarts; `session` is cleared when the browser closes. */
type AreaName = 'local' | 'session';

function extensionArea(area: AreaName): chrome.storage.StorageArea | undefined {
    return typeof chrome === 'undefined' ? undefined : chrome.storage?.[area];
}

function webStorage(area: AreaName): Storage {
    return area === 'local' ? localStorage : sessionStorage;
}

async function read(area: AreaName, key: string): Promise<unknown> {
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

async function write(area: AreaName, key: string, value: unknown): Promise<void> {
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

async function remove(area: AreaName, key: string): Promise<void> {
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

function tabScopeKey(tabId: number): string {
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

/** Validates an untrusted list of item ids: unique, non-empty strings, at most `limit`. */
function normalizeIds(raw: unknown, limit: number): string[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const ids = raw.filter((id): id is string => typeof id === 'string' && id.length > 0);
    return [...new Set(ids)].slice(0, limit);
}

/** Validates an untrusted list of pinned item ids: unique, non-empty strings. */
function normalizePins(raw: unknown): string[] {
    return normalizeIds(raw, MAX_CHAIN_LENGTH);
}

/** Validates an untrusted custom panel order: unique, non-empty strings. */
function normalizePanelOrder(raw: unknown): string[] {
    return normalizeIds(raw, MAX_CHAIN_LENGTH + MAX_PARALLEL_GROUPS);
}

/** Validates the pins saved with a preset, keeping only items of its rack, in chain order. */
export function presetPins(rack: RackState, raw: unknown): string[] {
    return panelOrder(rack.chain, normalizePins(raw));
}

/**
 * Validates the panel order saved with a preset: every item of its rack, or an empty list when
 * the order is missing or places the items in chain order anyway.
 */
export function presetPanelOrder(rack: RackState, raw: unknown): string[] {
    const order = normalizePanelOrder(raw);
    return isCustomPanelOrder(rack.chain, order) ? arrangePanels(rack.chain, order) : [];
}

/** A list of item ids that belongs to a tab, in `chrome.storage.session`. */
function tabList(prefix: string, tabId: number, normalize: (raw: unknown) => string[]) {
    const key = `${prefix}${tabId}`;
    return {
        /** The stored list, or `undefined` while nothing was stored for the tab yet. */
        async load(): Promise<string[] | undefined> {
            const raw = await read('session', key);
            return raw === undefined ? undefined : normalize(raw);
        },
        /** Saves the list; an empty list is kept, unlike a list that was never stored. */
        save(ids: string[]): Promise<void> {
            return write('session', key, ids);
        },
        /** Reports changes made by other extension pages of the tab, such as the popup. */
        subscribe(listener: (ids: string[]) => void): () => void {
            if (!extensionArea('session')) {
                return () => {};
            }
            const handler = (
                changes: Record<string, chrome.storage.StorageChange>,
                area: string,
            ) => {
                const change = changes[key];
                if (area === 'session' && change) {
                    listener(normalize(change.newValue));
                }
            };
            chrome.storage.onChanged.addListener(handler);
            return () => chrome.storage.onChanged.removeListener(handler);
        },
        clear(): Promise<void> {
            return remove('session', key);
        },
    };
}

export type TabList = ReturnType<typeof tabList>;

/**
 * The ids of the items pinned open in the tab's side panel, in the order they were pinned;
 * `load` gives `undefined` while nothing was pinned or unpinned in the tab yet.
 */
export function panelPinsStore(tabId: number): TabList {
    return tabList(PANEL_PINS_PREFIX, tabId, normalizePins);
}

/** The tab's custom side panel order; empty or never stored means chain order. */
export function panelOrderStore(tabId: number): TabList {
    return tabList(PANEL_ORDER_PREFIX, tabId, normalizePanelOrder);
}

/** Drops everything stored for a closed tab. */
export async function forgetTab(tabId: number) {
    await tabRackStore(tabId).clear();
    await remove('session', tabScopeKey(tabId));
    await panelPinsStore(tabId).clear();
    await panelOrderStore(tabId).clear();
}

export async function loadUserPresets(): Promise<UserPreset[]> {
    const raw = await read('local', PRESETS_KEY);
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw
        .filter(
            (item): item is { name: string; rack: unknown; pins?: unknown; order?: unknown } =>
                isRecord(item) && typeof item.name === 'string',
        )
        .map((item) => {
            const rack = normalizeRack(item.rack);
            const pins = presetPins(rack, item.pins);
            const order = presetPanelOrder(rack, item.order);
            return {
                name: item.name.slice(0, MAX_PRESET_NAME),
                rack,
                ...(pins.length > 0 ? { pins } : {}),
                ...(order.length > 0 ? { order } : {}),
            };
        });
}

export function saveUserPresets(presets: UserPreset[]): Promise<void> {
    return write('local', PRESETS_KEY, presets);
}

/** Where a rack is shown: the toolbar popup, the side panel or a window of its own. */
const RACK_VIEWS = ['popup', 'sidePanel', 'window'] as const;
export type RackView = (typeof RACK_VIEWS)[number];

/**
 * A whole stack as copied: the rack with every item's on/off and the rack's own, the items pinned
 * in the side panel, its custom panel order, whether its tab was being processed, and the view
 * it was copied from (absent outside the extension).
 */
export interface CopiedStack {
    rack: RackState;
    pins: string[];
    order: string[];
    processing: boolean;
    view?: RackView;
}

/** Validates an untrusted copied stack; `undefined` when there is none. */
export function normalizeCopiedStack(raw: unknown): CopiedStack | undefined {
    if (!isRecord(raw) || !('rack' in raw)) {
        return undefined;
    }
    const stack = raw;
    const rack = normalizeRack(stack.rack);
    const view = RACK_VIEWS.find((name) => name === stack.view);
    return {
        rack,
        pins: presetPins(rack, stack.pins),
        order: presetPanelOrder(rack, stack.order),
        processing: stack.processing === true,
        ...(view ? { view } : {}),
    };
}

/**
 * The copied stack, in `chrome.storage.local` so a stack copied in one tab can be pasted in
 * another, also after the browser restarts. It never touches the system clipboard.
 */
export const copiedStackStore = {
    async load(): Promise<CopiedStack | undefined> {
        return normalizeCopiedStack(await read('local', COPIED_STACK_KEY));
    },
    save(stack: CopiedStack): Promise<void> {
        return write('local', COPIED_STACK_KEY, stack);
    },
    /** Reports a stack copied in another rack window. */
    subscribe(listener: (stack: CopiedStack | undefined) => void): () => void {
        if (!extensionArea('local')) {
            return () => {};
        }
        const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            const change = changes[COPIED_STACK_KEY];
            if (area === 'local' && change) {
                listener(normalizeCopiedStack(change.newValue));
            }
        };
        chrome.storage.onChanged.addListener(handler);
        return () => chrome.storage.onChanged.removeListener(handler);
    },
};

/**
 * How a rack window shows its items: one panel at a time, the item picked in the chain strip;
 * `stacked` like the side panel, the pinned items one below another in panel order with the
 * picked one among them; or `row`, the same panels side by side.
 */
export type WindowLayout = 'single' | 'stacked' | 'row';

const WINDOW_LAYOUTS: readonly WindowLayout[] = ['single', 'stacked', 'row'];

/** The layout of rack windows outside the side panel, the same for every tab and window. */
export const windowLayoutStore = {
    async load(): Promise<WindowLayout> {
        const raw = await read('local', WINDOW_LAYOUT_KEY);
        return WINDOW_LAYOUTS.find((layout) => layout === raw) ?? 'single';
    },
    save(layout: WindowLayout): Promise<void> {
        return write('local', WINDOW_LAYOUT_KEY, layout);
    },
};
