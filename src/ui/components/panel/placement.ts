import type { HTMLAttributes } from 'react';

/**
 * Moving a panel among the stacked ones: `grip` goes on the handle in its header,
 * `target` on the panel it can be dropped on, and `marker` is the panel's drop marker class.
 */
interface PanelReorder {
    grip: HTMLAttributes<HTMLElement> & { draggable: boolean };
    target: HTMLAttributes<HTMLElement>;
    marker: string;
}

/**
 * Where the panel is shown: the rack window can pop the item out, a rack that stacks its panels
 * can also pin it open and move it among the others, and a window of the item's own has no chain
 * strip. Every panel can bypass its item from its header.
 */
export type PanelPlacement =
    | {
          kind: 'rack';
          /** Selects the item when the panel is used, among several panels open at once. */
          onSelect?: () => void;
          onPopOut?: () => void;
          pin?: { pinned: boolean; onToggle: () => void };
          reorder?: PanelReorder;
      }
    | { kind: 'window' };
