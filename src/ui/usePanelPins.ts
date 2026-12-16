import { useCallback } from 'react';
import { panelPinsStore } from '../shared/storage';
import { useTabList } from './useTabList';

/**
 * The items pinned open in the tab's side panel. Until something is pinned or unpinned in the
 * tab, `fallback` is pinned: every item of the rack. Items added to the rack start pinned.
 */
export function usePanelPins(tabId: number, fallback: string[]) {
    const { stored, replace } = useTabList(panelPinsStore, tabId);
    const pins = stored === null ? [] : (stored ?? fallback);

    /** Pins or unpins `id`; `known` drops pins of items no longer in the rack. */
    const toggle = useCallback(
        (id: string, known: (id: string) => boolean) => {
            const kept = pins.filter((pin) => pin !== id && known(pin));
            replace(pins.includes(id) ? kept : [...kept, id]);
        },
        [pins, replace],
    );

    /** Pins a newly added `id`; while every item is pinned by default, it already is. */
    const pin = useCallback(
        (id: string, known: (id: string) => boolean) => {
            if (stored === undefined || stored === null || pins.includes(id)) {
                return;
            }
            replace([...pins.filter(known), id]);
        },
        [stored, pins, replace],
    );

    return { pins, toggle, replace, pin };
}
