import { panelOrderStore } from '../shared/storage';
import { useTabList } from './useTabList';

/**
 * The tab's custom side panel order, as given to `arrangePanels`: empty while the panels follow
 * the chain. Presets save and restore it with the pins.
 */
export function usePanelOrder(tabId: number) {
    const { stored, replace } = useTabList(panelOrderStore, tabId);
    return { order: stored ?? [], replace };
}
