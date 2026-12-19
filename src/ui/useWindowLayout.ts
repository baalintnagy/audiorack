import { useEffect, useState } from 'react';
import { windowLayoutStore, type WindowLayout } from '../shared/storage';

/**
 * The layout of rack windows outside the side panel, as last chosen in any of them, and the
 * function that switches to another: choosing the layout already shown goes back to one panel
 * at a time.
 */
export function useWindowLayout() {
    const [layout, setLayout] = useState<WindowLayout>('single');

    useEffect(() => {
        let live = true;
        void windowLayoutStore.load().then((loaded) => {
            if (live) {
                setLayout(loaded);
            }
        });
        return () => {
            live = false;
        };
    }, []);

    return {
        layout,
        choose: (chosen: WindowLayout) => {
            const next = chosen === layout ? 'single' : chosen;
            setLayout(next);
            void windowLayoutStore.save(next);
        },
    };
}
