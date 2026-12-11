import { useCallback, useEffect, useState } from 'react';
import { loadPanelPins, savePanelPins, subscribePanelPins } from '../shared/storage';

/**
 * The items pinned open in the tab's side panel. Pins belong to the tab, survive the panel being
 * hidden while another tab is active, and follow changes made by the tab's other pages: loading a
 * preset in the popup also replaces the pins of an open side panel. Until something is pinned or
 * unpinned in the tab, `fallback` is pinned: every item of the rack.
 */
export function usePanelPins(tabId: number, fallback: string[]) {
    // `null` while loading, `undefined` while the tab has no pins of its own yet.
    const [stored, setStored] = useState<string[] | null | undefined>(null);

    useEffect(() => {
        let current = true;
        setStored(null);
        void loadPanelPins(tabId).then((loaded) => {
            if (current) {
                setStored(loaded);
            }
        });
        const unsubscribe = subscribePanelPins(tabId, setStored);
        return () => {
            current = false;
            unsubscribe();
        };
    }, [tabId]);

    const pins = stored === null ? [] : (stored ?? fallback);

    /** Replaces all pins, for example with those saved in a preset. */
    const replace = useCallback(
        (ids: string[]) => {
            setStored(ids);
            void savePanelPins(tabId, ids);
        },
        [tabId],
    );

    /** Pins or unpins `id`; `known` drops pins of items no longer in the rack. */
    const toggle = useCallback(
        (id: string, known: (id: string) => boolean) => {
            const kept = pins.filter((pin) => pin !== id && known(pin));
            replace(pins.includes(id) ? kept : [...kept, id]);
        },
        [pins, replace],
    );

    return { pins, toggle, replace };
}
