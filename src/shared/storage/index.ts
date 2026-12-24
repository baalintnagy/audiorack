/** What is kept in browser storage: racks, panel layouts, presets and the copied stack. */

import { remove } from './area';
import { tabRackStore, tabScopeKey } from './racks';
import { panelOrderStore, panelPinsStore } from './panels';

export {
    RackStore,
    loadSharedRack,
    resolveTabRack,
    setTabScope,
    sharedRackStore,
    tabRackStore,
    type RackScope,
} from './racks';
export {
    panelOrderStore,
    panelPinsStore,
    presetPanelOrder,
    presetPins,
    type TabList,
    type WindowLayout,
} from './panels';
export { hintsStore } from './hints';
export { loadUserPresets, saveUserPresets, type UserPreset } from './userPresets';
export {
    copiedStackStore,
    normalizeCopiedStack,
    type CopiedStack,
    type RackView,
} from './copiedStack';

/** The tabs being processed, kept in `chrome.storage.session` by the background worker. */
export const SESSIONS_KEY = 'sessions';

/** Drops everything stored for a closed tab. */
export async function forgetTab(tabId: number) {
    await tabRackStore(tabId).clear();
    await remove('session', tabScopeKey(tabId));
    await panelPinsStore(tabId).clear();
    await panelOrderStore(tabId).clear();
}
