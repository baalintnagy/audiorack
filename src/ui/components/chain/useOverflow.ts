import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Whether the chain has more content past its left and right edges, and the height of its
 * horizontal scrollbar, which the scroll arrows leave uncovered. `layout` names the items in
 * display order: the chain is measured again when it changes, not on every parameter edit.
 */
export function useOverflow(scroller: RefObject<HTMLDivElement | null>, layout: string) {
    const [overflow, setOverflow] = useState({ left: false, right: false, bar: 0 });
    const shown = useRef(overflow);
    useEffect(() => {
        const element = scroller.current;
        if (!element) {
            return;
        }
        const measure = () => {
            const left = element.scrollLeft > 1;
            const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
            // The offset height also holds the 1px top and bottom borders.
            const bar = Math.max(0, element.offsetHeight - element.clientHeight - 2);
            const previous = shown.current;
            // Only a real change sets state: an update queued on every edit, even one that
            // changes nothing, counts towards React's limit of nested updates while dragging.
            if (previous.left !== left || previous.right !== right || previous.bar !== bar) {
                shown.current = { left, right, bar };
                setOverflow(shown.current);
            }
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        element.addEventListener('scroll', measure, { passive: true });
        return () => {
            observer.disconnect();
            element.removeEventListener('scroll', measure);
        };
    }, [scroller, layout]);
    return overflow;
}
