import { useEffect, useRef, useState } from 'react';
import { displayOrder, findItem, isCustomPanelOrder, movePanel, panelOrder } from '../shared/chain';
import type { ChainItem, RackState } from '../shared/effects';
import { usePanelOrder } from './usePanelOrder';
import { usePanelPins } from './usePanelPins';
import { useReorder } from './useReorder';

/** Drag data type of a panel being moved in the side panel. */
const PANEL_DRAG_TYPE = 'application/x-audiorack-panel';

/**
 * Which panels a rack window shows, and in what order: the selected item, and in the side panel
 * the pinned items with the selection placed among them, in chain order or the tab's own. Picking
 * an item in the chain strip scrolls its panel into view; using a panel selects its item in place.
 */
export function useRackPanels(tabId: number, rack: RackState | undefined, isSidePanel: boolean) {
    const [selectedId, setSelectedId] = useState<string>();
    // Counts picks in the chain strip, so picking the selected item again still scrolls to it.
    const [picks, setPicks] = useState(0);
    // Outside the extension there is no tab; the demo pins under a placeholder id. Every rack
    // window of the tab reads the pins, so presets can save and restore them, but only the side
    // panel shows them. A tab that has not pinned anything yet starts with every item pinned, and
    // items added to the rack start pinned.
    const {
        pins,
        toggle: togglePin,
        replace: replacePins,
        pin,
    } = usePanelPins(tabId, rack ? displayOrder(rack.chain) : []);
    // The side panel can stack its panels in an order of the tab's own, saved with presets too.
    const { order, replace: replaceOrder } = usePanelOrder(tabId);
    // The panel moved with the keyboard, to give its grip focus again in its new place.
    const refocus = useRef<string | undefined>(undefined);
    /** Set while a panel that was used becomes the selection: it is already in view. */
    const pickedInPlace = useRef(false);

    // With several panels open, scroll the one picked in the chain strip to the top, just below
    // the chain strip that stays at the top of the side panel.
    useEffect(() => {
        const main = document.querySelector<HTMLElement>('.main.stacked');
        const inPlace = pickedInPlace.current;
        pickedInPlace.current = false;
        if (selectedId === undefined || !main || inPlace) {
            return;
        }
        const frame = main.querySelector<HTMLElement>('.chain-frame');
        main.style.setProperty('--chain-height', `${frame?.offsetHeight ?? 0}px`);
        main.querySelector(`.panel[data-item-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({
            block: 'start',
            behavior: 'smooth',
        });
    }, [selectedId, picks]);

    const chain = rack?.chain ?? [];
    const selected: ChainItem | undefined =
        (selectedId === undefined ? undefined : findItem(chain, selectedId)) ?? chain[0];

    // Panels in the side panel keep their stacked size even when only one is open.
    const known = (id: string) => findItem(chain, id) !== undefined;
    const pinnedIds = new Set(isSidePanel ? panelOrder(chain, pins) : []);
    const shownIds =
        pinnedIds.size > 0 ? panelOrder(chain, [...pinnedIds, selected?.id], order) : [];
    const panels: (ChainItem | undefined)[] =
        pinnedIds.size > 0 ? shownIds.map((id) => findItem(chain, id)) : [selected];

    const reorder = useReorder(
        shownIds.length,
        (from, to) => replaceOrder(movePanel(chain, order, shownIds, from, to)),
        PANEL_DRAG_TYPE,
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
        customOrder: isSidePanel && isCustomPanelOrder(chain, order),
        stacked: isSidePanel,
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
