import { useEffect, useRef, useState } from 'react';
import { displayOrder, findItem, isCustomPanelOrder, movePanel, panelOrder } from '../shared/chain';
import type { ChainItem, RackState } from '../shared/effects';
import type { WindowLayout } from '../shared/storage';
import { usePanelOrder } from './usePanelOrder';
import { usePanelPins } from './usePanelPins';
import { useReorder } from './useReorder';

/** Drag data type of a panel being moved among stacked panels. */
const PANEL_DRAG_TYPE = 'application/x-audiorack-panel';

/**
 * Which panels a rack window shows, and in what order: the selected item, and in a `stacked` or
 * `row` layout, as in the side panel, the pinned items with the selection placed among them, in
 * chain order or the tab's own. Picking an item in the chain strip scrolls its panel into view;
 * using a panel selects its item in place.
 */
export function useRackPanels(tabId: number, rack: RackState | undefined, layout: WindowLayout) {
    const pinning = layout !== 'single';
    const [selectedId, setSelectedId] = useState<string>();
    // Counts picks in the chain strip, so picking the selected item again still scrolls to it.
    const [picks, setPicks] = useState(0);
    // Outside the extension there is no tab; the demo pins under a placeholder id. Every rack
    // window of the tab reads the pins, so presets can save and restore them, but only windows
    // that stack their panels or set them side by side show them. A tab that has not pinned anything yet starts with every item pinned, and
    // items added to the rack start pinned.
    const {
        pins,
        toggle: togglePin,
        replace: replacePins,
        pin,
    } = usePanelPins(tabId, rack ? displayOrder(rack.chain) : []);
    // Stacked panels can follow an order of the tab's own, saved with presets too.
    const { order, replace: replaceOrder } = usePanelOrder(tabId);
    // The panel moved with the keyboard, to give its grip focus again in its new place.
    const refocus = useRef<string | undefined>(undefined);
    /** Set while a panel that was used becomes the selection: it is already in view. */
    const pickedInPlace = useRef(false);

    // With several panels open, scroll the one picked in the chain strip into view: to the top,
    // just below the chain strip that stays at the top of a stacked window, or to the left end
    // of a row.
    useEffect(() => {
        const main = document.querySelector<HTMLElement>('.main.stacked, .main.row');
        const inPlace = pickedInPlace.current;
        pickedInPlace.current = false;
        if (selectedId === undefined || !main || inPlace) {
            return;
        }
        const frame = main.querySelector<HTMLElement>('.chain-frame');
        main.style.setProperty('--chain-height', `${frame?.offsetHeight ?? 0}px`);
        const panel = main.querySelector(`.panel[data-item-id="${CSS.escape(selectedId)}"]`);
        const row = main.querySelector('.panel-row');
        if (!panel || !row) {
            panel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            return;
        }
        // Scrolled by the row itself: a smooth scrollIntoView stalls in a row of live displays.
        row.scrollTo({
            left:
                row.scrollLeft +
                panel.getBoundingClientRect().left -
                row.getBoundingClientRect().left,
            behavior: 'smooth',
        });
    }, [selectedId, picks]);

    const chain = rack?.chain ?? [];
    const selected: ChainItem | undefined =
        (selectedId === undefined ? undefined : findItem(chain, selectedId)) ?? chain[0];

    // Stacked panels keep their stacked size even when only one is open.
    const known = (id: string) => findItem(chain, id) !== undefined;
    const pinnedIds = new Set(pinning ? panelOrder(chain, pins) : []);
    const shownIds =
        pinnedIds.size > 0 ? panelOrder(chain, [...pinnedIds, selected?.id], order) : [];
    const panels: (ChainItem | undefined)[] =
        pinnedIds.size > 0 ? shownIds.map((id) => findItem(chain, id)) : [selected];

    const reorder = useReorder(
        shownIds.length,
        (from, to) => replaceOrder(movePanel(chain, order, shownIds, from, to)),
        PANEL_DRAG_TYPE,
        layout === 'row' ? 'horizontal' : 'vertical',
    );

    useEffect(() => {
        const id = refocus.current;
        refocus.current = undefined;
        if (id !== undefined) {
            document
                .querySelector<HTMLElement>(`.panel[data-item-id="${CSS.escape(id)}"] .panel-grip`)
                ?.focus();
        }
    }, [order]);

    return {
        selected,
        setSelectedId,
        /** Picks an item in the chain strip, scrolling its panel into view. */
        select: (id: string) => {
            setSelectedId(id);
            setPicks((count) => count + 1);
        },
        /** Using a panel selects its item in the chain strip, leaving the panel in place. */
        selectInPlace: (id: string) => {
            if (id !== selected?.id) {
                pickedInPlace.current = true;
                setSelectedId(id);
            }
        },
        known,
        pins,
        togglePin,
        replacePins,
        pin,
        order,
        replaceOrder,
        customOrder: pinning && isCustomPanelOrder(chain, order),
        layout,
        /** Whether the pinned panels are shown, stacked or side by side, with pins and grips. */
        pinning,
        pinnedIds,
        shownIds,
        panels,
        reorder,
        /** Gives a panel's grip focus again once the order changed. */
        refocusAfterMove: (id: string) => {
            refocus.current = id;
        },
    };
}
