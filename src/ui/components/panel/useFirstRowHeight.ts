import { useLayoutEffect, useRef, useState } from 'react';

/** The bottom of the first line of a row of controls, which may wrap onto more. */
function firstLineBottom(row: Element): number | undefined {
    const groups = Array.from(row.children, (child) => child.getBoundingClientRect()).filter(
        (rect) => rect.height > 0,
    );
    const line = groups.filter((rect) => Math.abs(rect.top - groups[0].top) < 1);
    return line.length > 0 ? Math.max(...line.map((rect) => rect.bottom)) : undefined;
}

/**
 * The height that takes an element, placed right after an editor, down to the bottom of the
 * editor's first row of control groups, or to the end of the editor if that row is scrolled off
 * below it. Give the element the returned `ref`; `height` is undefined until measured.
 */
export function useFirstRowHeight<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [height, setHeight] = useState<number>();
    useLayoutEffect(() => {
        const element = ref.current;
        const editor = element?.previousElementSibling;
        if (!element || !editor) {
            return;
        }
        const measure = () => {
            const row = editor.querySelector('.control-row');
            const bottom = row ? firstLineBottom(row) : undefined;
            if (bottom === undefined) {
                return;
            }
            const box = editor.getBoundingClientRect();
            const gap = element.getBoundingClientRect().top - box.top;
            const end = Math.min(bottom + editor.scrollTop, box.bottom - gap);
            setHeight(Math.max(0, Math.round(end - box.top - gap)));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(editor);
        Array.from(editor.children).forEach((child) => observer.observe(child));
        return () => observer.disconnect();
    }, []);
    return { ref, height };
}
