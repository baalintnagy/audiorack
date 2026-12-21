import { useEffect, useRef } from 'react';
import { displayOrder, stepSelection } from '../../shared/chain';
import { isParallelGroup, type ChainItem } from '../../shared/effects';
import { useChainDrag } from '../useChainDrag';
import type { ChainHandlers } from './chain/handlers';
import { EffectSlot } from './chain/EffectSlot';
import { GroupBlock } from './chain/GroupBlock';
import { useOverflow } from './chain/useOverflow';
import { ScrollArrow } from './chain/ScrollArrow';

/** Width kept clear at each scrolled edge for the scroll arrows. */
const EDGE = 40;

/** Selection steps for the keys the chain handles; Home and End go all the way. */
const SELECTION_KEYS: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    Home: -Infinity,
    End: Infinity,
};

const NO_PINS: ReadonlySet<string> = new Set();

export function ChainStrip({
    chain,
    selectedId,
    pinnedIds = NO_PINS,
    full,
    handlers,
}: {
    chain: ChainItem[];
    selectedId: string | undefined;
    /** Items pinned open among the stacked panels, marked with a pin. */
    pinnedIds?: ReadonlySet<string>;
    /** Whether the rack already holds the maximum number of effects. */
    full: boolean;
    handlers: ChainHandlers;
}) {
    const drag = useChainDrag(chain, handlers.onMove);
    const scroller = useRef<HTMLDivElement>(null);
    const layout = displayOrder(chain).join();
    const overflow = useOverflow(scroller, layout);

    // Bring the selection into view when it changes or the items around it move.
    useEffect(() => {
        const element = scroller.current;
        const item =
            selectedId === undefined
                ? null
                : element?.querySelector<HTMLElement>(`[data-item-id="${selectedId}"]`);
        if (!element || !item) {
            return;
        }
        const view = element.getBoundingClientRect();
        const box = item.getBoundingClientRect();
        // Keep the item clear of the scroll arrows.
        if (box.left < view.left + EDGE) {
            element.scrollBy({ left: box.left - view.left - EDGE, behavior: 'smooth' });
        } else if (box.right > view.right - EDGE) {
            element.scrollBy({ left: box.right - view.right + EDGE, behavior: 'smooth' });
        }
    }, [selectedId, layout]);

    const page = (direction: number) => {
        const element = scroller.current;
        element?.scrollBy({ left: direction * element.clientWidth * 0.75, behavior: 'smooth' });
    };

    return (
        <div className="chain-frame">
            <div
                ref={scroller}
                className="chain"
                role="list"
                aria-label="Effect chain"
                aria-keyshortcuts="ArrowLeft ArrowRight Home End"
                tabIndex={0}
                onDragOver={(event) => drag.over(event)}
                onDragLeave={drag.leave}
                onDrop={drag.drop}
                onWheel={(event) => {
                    // Let a regular mouse wheel scroll the horizontal chain.
                    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                        event.currentTarget.scrollLeft += event.deltaY;
                    }
                }}
                onKeyDown={(event) => {
                    const step = SELECTION_KEYS[event.key];
                    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) {
                        return;
                    }
                    event.preventDefault();
                    const next = stepSelection(chain, selectedId, step);
                    if (next !== undefined) {
                        handlers.onSelect(next);
                    }
                }}
            >
                <div className="chain-io in">IN</div>
                {chain.map((item, index) =>
                    isParallelGroup(item) ? (
                        <GroupBlock
                            key={item.id}
                            group={item}
                            index={index}
                            last={index === chain.length - 1}
                            selectedId={selectedId}
                            pinnedIds={pinnedIds}
                            full={full}
                            handlers={handlers}
                            drag={drag}
                        />
                    ) : (
                        <EffectSlot
                            key={item.id}
                            effect={item}
                            position={{ index }}
                            last={index === chain.length - 1}
                            selected={item.id === selectedId}
                            pinned={pinnedIds.has(item.id)}
                            handlers={handlers}
                            drag={drag}
                        />
                    ),
                )}
                {chain.length === 0 && (
                    <div className="chain-empty">No effects yet — add one with + above</div>
                )}
                <div className="chain-io out">OUT</div>
            </div>
            {overflow.left && (
                <ScrollArrow onPage={() => page(-1)} scroller={scroller} bar={overflow.bar} />
            )}
            {overflow.right && (
                <ScrollArrow right onPage={() => page(1)} scroller={scroller} bar={overflow.bar} />
            )}
        </div>
    );
}
