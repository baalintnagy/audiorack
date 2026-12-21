import { useState } from 'react';
import type { WindowLayout } from '../shared/storage';

/** The layout after `layout` in `layouts`, wrapping around; `layout` itself if there is none. */
export function nextLayout(layout: WindowLayout, layouts: readonly WindowLayout[]): WindowLayout {
    return layouts[(layouts.indexOf(layout) + 1) % layouts.length] ?? layout;
}

/**
 * The layout of a rack window outside the side panel, and the function that moves on to the next
 * of `layouts`. Every window starts with one panel at a time.
 */
export function useWindowLayout(layouts: readonly WindowLayout[]) {
    const [layout, setLayout] = useState<WindowLayout>('single');
    return {
        layout,
        cycle: () => setLayout((current) => nextLayout(current, layouts)),
    };
}
