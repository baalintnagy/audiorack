import type { ChainPosition } from '../../../shared/chain';
import type { AddKind } from '../AddMenu';

export interface ChainHandlers {
    onSelect: (id: string) => void;
    onToggle: (id: string) => void;
    onRemove: (id: string) => void;
    onMove: (id: string, position: ChainPosition) => void;
    /** Adds an effect or group; at the selection when `position` is omitted. */
    onAdd: (kind: AddKind, position?: ChainPosition) => void;
}
