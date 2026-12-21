/** The stack last copied in any rack window, ready to paste into another. */

import type { RackState } from '../effects';
import { isRecord } from '../guards';
import { normalizeRack } from '../normalize';
import { extensionArea, read, write } from './area';
import { presetPanelOrder, presetPins } from './panels';

/** The stack last copied in any rack window, ready to paste into any other. */
const COPIED_STACK_KEY = 'copiedStack';

/** Where a rack is shown: the toolbar popup, the side panel or a window of its own. */
const RACK_VIEWS = ['popup', 'sidePanel', 'window'] as const;

export type RackView = (typeof RACK_VIEWS)[number];

/**
 * A whole stack as copied: the rack with every item's on/off and the rack's own, the items pinned
 * in the side panel, its custom panel order, whether its tab was being processed, and the view
 * it was copied from (absent outside the extension).
 */
export interface CopiedStack {
    rack: RackState;
    pins: string[];
    order: string[];
    processing: boolean;
    view?: RackView;
}

/** Validates an untrusted copied stack; `undefined` when there is none. */
export function normalizeCopiedStack(raw: unknown): CopiedStack | undefined {
    if (!isRecord(raw) || !('rack' in raw)) {
        return undefined;
    }
    const stack = raw;
    const rack = normalizeRack(stack.rack);
    const view = RACK_VIEWS.find((name) => name === stack.view);
    return {
        rack,
        pins: presetPins(rack, stack.pins),
        order: presetPanelOrder(rack, stack.order),
        processing: stack.processing === true,
        ...(view ? { view } : {}),
    };
}

/**
 * The copied stack, in `chrome.storage.local` so a stack copied in one tab can be pasted in
 * another, also after the browser restarts. It never touches the system clipboard.
 */
export const copiedStackStore = {
    async load(): Promise<CopiedStack | undefined> {
        return normalizeCopiedStack(await read('local', COPIED_STACK_KEY));
    },
    save(stack: CopiedStack): Promise<void> {
        return write('local', COPIED_STACK_KEY, stack);
    },
    /** Reports a stack copied in another rack window. */
    subscribe(listener: (stack: CopiedStack | undefined) => void): () => void {
        if (!extensionArea('local')) {
            return () => {};
        }
        const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            const change = changes[COPIED_STACK_KEY];
            if (area === 'local' && change) {
                listener(normalizeCopiedStack(change.newValue));
            }
        };
        chrome.storage.onChanged.addListener(handler);
        return () => chrome.storage.onChanged.removeListener(handler);
    },
};
