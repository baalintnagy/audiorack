import { EFFECT_OVERVIEW, infoSubject } from '../../hints/info';
import type { BranchRef, ChainPosition } from '../../../shared/chain';
import { isBandSplit, itemColor, itemInfo, type ParallelGroup } from '../../../shared/effects';
import { MAX_CHAIN_LENGTH } from '../../../shared/normalize';
import { branchColor } from '../../editors/types';
import { branchName, formatBandRange } from '../../format';
import { groupOutputPeak } from '../../telemetry';
import type { ChainDrag } from '../../useChainDrag';
import { AddMenu } from '../AddMenu';
import type { ChainHandlers } from './handlers';
import { PinBadge, PowerButton, SlotMeter, SlotRemove } from './slotParts';
import { EffectSlot } from './EffectSlot';

function BranchLane({
    group,
    index,
    selectedId,
    pinnedIds,
    full,
    handlers,
    drag,
}: {
    group: ParallelGroup;
    index: number;
    selectedId: string | undefined;
    pinnedIds: ReadonlySet<string>;
    full: boolean;
    handlers: ChainHandlers;
    drag: ChainDrag;
}) {
    const branch = group.branches[index];
    const ref: BranchRef = { groupId: group.id, branchId: branch.id };
    const end: ChainPosition = { branch: ref, index: branch.effects.length };
    const range = group.crossovers && formatBandRange(group.crossovers, index);
    return (
        <div
            className={[
                'lane',
                branch.mute ? 'muted' : '',
                branch.effects.length === 0 && drag.isTarget(end) ? 'drop-into' : '',
            ].join(' ')}
            style={{ '--lane-color': branchColor(group, index) }}
            role="list"
            aria-label={`Branch ${branchName(index)}`}
            onDragOver={(event) => drag.over(event, ref)}
            onDrop={drag.drop}
        >
            <span
                className="lane-label"
                title={
                    [range, branch.mute ? 'Muted' : undefined].filter(Boolean).join(' · ') ||
                    undefined
                }
            >
                {branchName(index)}
            </span>
            {branch.effects.map((effect, effectIndex) => (
                <EffectSlot
                    key={effect.id}
                    effect={effect}
                    position={{ branch: ref, index: effectIndex }}
                    last={effectIndex === branch.effects.length - 1}
                    selected={effect.id === selectedId}
                    pinned={pinnedIds.has(effect.id)}
                    handlers={handlers}
                    drag={drag}
                />
            ))}
            {branch.effects.length === 0 && <span className="lane-dry">{range ?? 'Dry'}</span>}
            <AddMenu
                variant="lane"
                disabled={full}
                disabledReason={`The rack holds up to ${MAX_CHAIN_LENGTH} effects`}
                onAdd={(kind) => handlers.onAdd(kind, end)}
            />
        </div>
    );
}

export function GroupBlock({
    group,
    index,
    last,
    selectedId,
    pinnedIds,
    full,
    handlers,
    drag,
}: {
    group: ParallelGroup;
    index: number;
    last: boolean;
    selectedId: string | undefined;
    pinnedIds: ReadonlySet<string>;
    full: boolean;
    handlers: ChainHandlers;
    drag: ChainDrag;
}) {
    const info = itemInfo(group);
    return (
        <div
            role="listitem"
            data-item-id={group.id}
            className={[
                'group',
                group.id === selectedId ? 'selected' : '',
                group.bypass ? 'bypassed' : '',
                drag.markers({ index }, last),
            ].join(' ')}
            style={{ '--slot-color': itemColor(group) }}
            draggable
            onDragStart={(event) => drag.start(event, group.id, true)}
            onDragEnd={drag.end}
            onClick={() => handlers.onSelect(group.id)}
            title={
                isBandSplit(group)
                    ? 'Band split\nEach branch processes one frequency band'
                    : 'Parallel group\nProcesses and blends separate branches'
            }
            data-effect={infoSubject(group)}
            data-info={EFFECT_OVERVIEW}
        >
            <div className="group-head">
                <PowerButton item={group} label={info.label} onToggle={handlers.onToggle} />
                <span className="group-name">{info.short}</span>
                {pinnedIds.has(group.id) && <PinBadge />}
            </div>
            <div className="group-lanes">
                {group.branches.map((branch, branchIndex) => (
                    <BranchLane
                        key={branch.id}
                        group={group}
                        index={branchIndex}
                        selectedId={selectedId}
                        pinnedIds={pinnedIds}
                        full={full}
                        handlers={handlers}
                        drag={drag}
                    />
                ))}
            </div>
            <SlotRemove item={group} label={info.label} onRemove={handlers.onRemove} />
            <SlotMeter
                item={group}
                peak={(telemetry) => groupOutputPeak(telemetry, group.id)}
                className="slot-activity group-activity"
            />
        </div>
    );
}
