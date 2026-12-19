import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';

/** Which way the rows of a reorderable list run. */
export type ReorderAxis = 'vertical' | 'horizontal';

/**
 * Moves with Alt and the arrows along the axis, as insertion points relative to the item's own
 * index.
 */
const KEY_STEPS: Record<ReorderAxis, Record<string, number>> = {
    vertical: { ArrowUp: -1, ArrowDown: 2 },
    horizontal: { ArrowLeft: -1, ArrowRight: 2 },
};

/**
 * Reordering a list of `count` items by dragging its rows, or with Alt+↑/↓ on a row's focused
 * control (Alt+←/→ for a list whose `axis` is horizontal). `onMove(from, to)` moves the item at `from` to the insertion point `to` (0 before
 * the first item, `count` after the last). Each row spreads `rowProps(index)` and adds
 * `marker(index)` to its classes, which shows where a dragged item would land; its control
 * passes key presses to `keyMove`, which tells whether it moved the item. A row dragged by a
 * handle of its own spreads `targetProps(index)` and its handle `sourceProps(index)` instead.
 * `dragging` turns on just after a drag starts, so the list may change its layout for it.
 */
export function useReorder(
    count: number,
    onMove: (from: number, to: number) => void,
    dragType: string,
    axis: ReorderAxis = 'vertical',
) {
    const dragFrom = useRef<number | undefined>(undefined);
    const [dropAt, setDropAt] = useState<number>();
    const [dragging, setDragging] = useState(false);

    const end = () => {
        dragFrom.current = undefined;
        setDropAt(undefined);
        setDragging(false);
    };

    /** `image` gives the element shown under the pointer, by default the dragged one. */
    const sourceProps = (
        index: number,
        data: string,
        image?: (source: HTMLElement) => Element | null | undefined,
    ) => ({
        draggable: true,
        onDragStart: (event: DragEvent<HTMLElement>) => {
            dragFrom.current = index;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData(dragType, data);
            const shown = image?.(event.currentTarget);
            if (shown) {
                const box = shown.getBoundingClientRect();
                event.dataTransfer.setDragImage(
                    shown,
                    event.clientX - box.left,
                    event.clientY - box.top,
                );
            }
            // Changing the layout while the drag starts would cancel it in Chrome.
            setTimeout(() => setDragging(dragFrom.current !== undefined));
        },
        onDragEnd: end,
    });

    const targetProps = (index: number) => ({
        onDragOver: (event: DragEvent<HTMLElement>) => {
            if (dragFrom.current === undefined) {
                return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            // The upper (left) half of a row drops before it, the other half after it.
            const box = event.currentTarget.getBoundingClientRect();
            const before =
                axis === 'vertical'
                    ? event.clientY < box.top + box.height / 2
                    : event.clientX < box.left + box.width / 2;
            const at = before ? index : index + 1;
            if (at !== dropAt) {
                setDropAt(at);
            }
        },
        onDrop: (event: DragEvent<HTMLElement>) => {
            event.preventDefault();
            if (dragFrom.current !== undefined && dropAt !== undefined) {
                onMove(dragFrom.current, dropAt);
            }
            end();
        },
    });

    const rowProps = (index: number, data: string) => ({
        ...sourceProps(index, data),
        ...targetProps(index),
    });

    const marker = (index: number) => {
        if (dropAt === index) {
            return 'drop-before';
        }
        return dropAt === count && index === count - 1 ? 'drop-after' : '';
    };

    const keyMove = (event: KeyboardEvent<HTMLElement>, index: number): boolean => {
        const step = event.altKey ? KEY_STEPS[axis][event.key] : undefined;
        if (step === undefined) {
            return false;
        }
        event.preventDefault();
        onMove(index, index + step);
        return true;
    };

    return { rowProps, sourceProps, targetProps, marker, keyMove, dragging };
}
