import { useCallback, useEffect, useState } from 'react';
import type { TabList } from '../shared/storage';

/**
 * A list of item ids that belongs to the tab, such as its side panel pins. It survives the panel
 * being hidden while another tab is active and follows changes made by the tab's other pages:
 * loading a preset in the popup also changes an open side panel. `stored` is `null` while
 * loading and `undefined` while nothing was stored for the tab yet.
 */
export function useTabList(store: (tabId: number) => TabList, tabId: number) {
    const [stored, setStored] = useState<string[] | null | undefined>(null);

    useEffect(() => {
        let current = true;
        const list = store(tabId);
        setStored(null);
        void list.load().then((loaded) => {
            if (current) {
                setStored(loaded);
            }
        });
        const unsubscribe = list.subscribe(setStored);
        return () => {
            current = false;
            unsubscribe();
        };
    }, [store, tabId]);

    /** Replaces the whole list. */
    const replace = useCallback(
        (ids: string[]) => {
            setStored(ids);
            void store(tabId).save(ids);
        },
        [store, tabId],
    );

    return { stored, replace };
}
