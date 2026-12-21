import type { ReactNode } from 'react';
import type { WindowLayout } from '../../../shared/storage';
import type { Backend } from '../../backend';
import { nextLayout } from '../../useWindowLayout';
import { IconButton } from '../Controls';
import {
    PopOutIcon,
    ResetOrderIcon,
    SideBySideIcon,
    SidePanelIcon,
    SinglePanelIcon,
    StackedPanelsIcon,
} from '../icons';

/** Where a rack window is shown, and how it lays out its panels. */
export interface WindowKind {
    isPopup: boolean;
    isSidePanel: boolean;
    /** How the panels are laid out; always stacked in the side panel. */
    layout: WindowLayout;
    /** The layouts the layout button cycles through, in order; empty if it cannot switch. */
    layouts: readonly WindowLayout[];
    /** Switches to the next of `layouts`. */
    onNextLayout: () => void;
}

/** How the layout button shows each layout: its icon, its name and what it shows. */
const LAYOUT_BUTTONS = {
    single: {
        icon: <SinglePanelIcon />,
        name: 'One panel at a time',
        detail: 'The panel of the item picked in the chain',
    },
    stacked: {
        icon: <StackedPanelsIcon />,
        name: 'Pinned panels stacked',
        detail: 'All pinned panels one below another, as in the side panel',
    },
    row: {
        icon: <SideBySideIcon />,
        name: 'Pinned panels side by side',
        detail: 'All pinned panels in a row that scrolls sideways',
    },
} satisfies Record<WindowLayout, { icon: ReactNode; name: string; detail: string }>;

/**
 * Moving the rack between the side panel and a window, laying out its panels outside the side
 * panel, and resetting the panel order.
 */
export function WindowButtons({
    backend,
    window: { isPopup, isSidePanel, layout, layouts, onNextLayout },
    customOrder,
    onResetOrder,
}: {
    backend: Backend;
    window: WindowKind;
    customOrder: boolean;
    onResetOrder: () => void;
}) {
    const shown =
        layouts.length > 1 ||
        (!isSidePanel && backend.dockToSidePanel !== undefined) ||
        customOrder ||
        ((isPopup || isSidePanel) && backend.popOut !== undefined);
    if (!shown) {
        return null;
    }
    return (
        <>
            <div className="header-separator" aria-hidden="true" />
            <div className="header-actions">
                {layouts.length > 1 && (
                    <IconButton
                        className="header-window"
                        label={`Panel layout: ${LAYOUT_BUTTONS[layout].name}`}
                        hint={`${LAYOUT_BUTTONS[layout].name}\n${LAYOUT_BUTTONS[layout].detail}\nClick for: ${LAYOUT_BUTTONS[nextLayout(layout, layouts)].name}`}
                        info="layout"
                        onClick={onNextLayout}
                    >
                        {LAYOUT_BUTTONS[layout].icon}
                    </IconButton>
                )}
                {!isSidePanel && backend.dockToSidePanel && (
                    <IconButton
                        className="header-window"
                        label="Dock in the side panel"
                        info="dock"
                        onClick={() => backend.dockToSidePanel?.()}
                    >
                        <SidePanelIcon />
                    </IconButton>
                )}
                {customOrder && (
                    <IconButton
                        className="header-window"
                        label="Reset the panel order to the chain order"
                        info="resetOrder"
                        onClick={onResetOrder}
                    >
                        <ResetOrderIcon />
                    </IconButton>
                )}
                {(isPopup || isSidePanel) && backend.popOut && (
                    <IconButton
                        className="header-window"
                        label="Open in a larger window"
                        info="popOutWindow"
                        onClick={() => void backend.popOut?.()}
                    >
                        <PopOutIcon />
                    </IconButton>
                )}
            </div>
        </>
    );
}
