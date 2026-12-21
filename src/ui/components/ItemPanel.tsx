import { useState } from 'react';
import { isParallelGroup, itemColor, type ChainItem } from '../../shared/effects';
import { infoSubject } from '../hints/info';
import { ParallelEditor } from '../editors/parallel/ParallelEditor';
import type { RackActions } from '../useRack';
import { IconButton } from './Controls';
import { FlattenIcon } from './icons';
import type { PanelPlacement } from './panel/placement';
import { PanelHeader } from './panel/PanelHeader';
import { EffectPanel } from './panel/EffectPanel';

/** The editor area for an effect or parallel group; `selected` marks it among several. */
export function ItemPanel({
    item,
    placement,
    actions,
    hint,
    selected = false,
}: {
    item: ChainItem | undefined;
    placement: PanelPlacement;
    actions: RackActions;
    hint?: string;
    selected?: boolean;
}) {
    // Which analyzer is frozen; kept by id, so a panel that shows another one starts live.
    const [frozenId, setFrozenId] = useState<string>();
    const frozen = item !== undefined && frozenId === item.id;
    const reorder = placement.kind === 'rack' ? placement.reorder : undefined;
    // Any press in the panel, or focus moving into it, selects its item. Captured, so knobs and
    // displays that handle the press themselves still select it.
    const onSelect = placement.kind === 'rack' ? placement.onSelect : undefined;
    return (
        <section
            onPointerDownCapture={onSelect}
            onFocusCapture={onSelect}
            className={`panel ${item?.bypass ? 'effect-bypassed' : ''} ${selected ? 'selected' : ''} ${frozen ? 'frozen' : ''} ${reorder?.marker ?? ''}`}
            data-item-id={item?.id}
            data-effect={item && infoSubject(item)}
            {...reorder?.target}
            style={item ? { '--effect-color': itemColor(item) } : undefined}
        >
            {!item && (
                <div className="empty">
                    <p>The rack is empty.</p>
                    <p>Use “+” to add an effect, or pick a preset.</p>
                </div>
            )}
            {item && isParallelGroup(item) && (
                <>
                    <PanelHeader item={item} placement={placement} actions={actions}>
                        <IconButton
                            small
                            label="Flatten the group into a series chain"
                            hint="Flatten: replace the group with its effects in series"
                            info="flatten"
                            onClick={() => actions.ungroup(item.id)}
                        >
                            <FlattenIcon />
                        </IconButton>
                    </PanelHeader>
                    <ParallelEditor
                        group={item}
                        update={(updater) => actions.updateGroup(item.id, updater)}
                    />
                </>
            )}
            {item && !isParallelGroup(item) && (
                <EffectPanel
                    effect={item}
                    placement={placement}
                    actions={actions}
                    frozen={frozen}
                    onFreeze={(next) => setFrozenId(next ? item.id : undefined)}
                />
            )}
            {hint && <div className="idle-hint">{hint}</div>}
        </section>
    );
}
