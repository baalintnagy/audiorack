/** A tab's pinned panels and custom panel order, and those saved with a preset. */

import { arrangePanels, isCustomPanelOrder, panelOrder } from '../chain';
import type { RackState } from '../effects';
import { MAX_CHAIN_LENGTH, MAX_PARALLEL_GROUPS } from '../normalize';
import { extensionArea, read, remove, write } from './area';

const PANEL_PINS_PREFIX = 'panelPins:';

const PANEL_ORDER_PREFIX = 'panelOrder:';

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

/**
 * How a rack window shows its items: one panel at a time, the item picked in the chain strip;
 * `stacked` like the side panel, the pinned items one below another in panel order with the
 * picked one among them; or `row`, the same panels side by side.
 */
export type WindowLayout = 'single' | 'stacked' | 'row';
