import type { RefObject } from 'react';
import { ChevronIcon } from '../icons';

/**
 * Pages the chain left or right. Hovering it while dragging an item scrolls too, so items can
 * be dropped beyond the visible part of the chain.
 */
export function ScrollArrow({
    right = false,
    onPage,
    scroller,
    bar,
}: {
    right?: boolean;
    onPage: () => void;
    scroller: RefObject<HTMLDivElement | null>;
    bar: number;
}) {
    const label = right ? 'Scroll chain right' : 'Scroll chain left';
    return (
        <button
            type="button"
            className={`chain-scroll ${right ? 'right' : 'left'}`}
            aria-label={label}
            title={label}
            tabIndex={-1}
            style={{ bottom: bar + 1 }}
            onClick={onPage}
            onDragOver={() => scroller.current?.scrollBy({ left: right ? 16 : -16 })}
        >
            <ChevronIcon right={right} />
        </button>
    );
}
