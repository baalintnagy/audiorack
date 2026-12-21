import { EFFECT_OVERVIEW } from '../../hints/info';
import type { ChainPosition } from '../../../shared/chain';
import { EFFECT_INFO, itemColor, type Effect } from '../../../shared/effects';
import { outputPeak } from '../../telemetry';
import type { ChainDrag } from '../../useChainDrag';
import type { ChainHandlers } from './handlers';
import { PinBadge, PowerButton, SlotMeter, SlotRemove } from './slotParts';

export function EffectSlot({
    effect,
    position,
    last,
    selected,
    pinned,
    handlers,
    drag,
}: {
    effect: Effect;
    position: ChainPosition;
    last: boolean;
    selected: boolean;
    pinned: boolean;
    handlers: ChainHandlers;
    drag: ChainDrag;
}) {
    const info = EFFECT_INFO[effect.type];
    const compact = position.branch !== undefined;
    return (
        <div
            role="listitem"
            data-item-id={effect.id}
            className={[
                'slot',
                compact ? 'compact' : '',
                info.category === 'analyzer' ? 'analyzer' : '',
                selected ? 'selected' : '',
                effect.bypass ? 'bypassed' : '',
                drag.markers(position, last),
            ].join(' ')}
            style={{ '--slot-color': itemColor(effect) }}
            draggable
            onDragStart={(event) => drag.start(event, effect.id, false)}
            onDragEnd={drag.end}
            onClick={(event) => {
                event.stopPropagation();
                handlers.onSelect(effect.id);
            }}
            title={`${info.label}\n${info.description}`}
            data-effect={effect.type}
            data-info={EFFECT_OVERVIEW}
        >
            {compact ? (
                <>
                    <PowerButton item={effect} label={info.label} onToggle={handlers.onToggle} />
                    <span className="slot-name">{info.short}</span>
                    {pinned && <PinBadge />}
                    <SlotRemove item={effect} label={info.label} onRemove={handlers.onRemove} />
                </>
            ) : (
                <>
                    <div className="slot-top">
                        <PowerButton
                            item={effect}
                            label={info.label}
                            onToggle={handlers.onToggle}
                        />
                        {pinned && <PinBadge />}
                        <span className="slot-index">{position.index + 1}</span>
                        <SlotRemove item={effect} label={info.label} onRemove={handlers.onRemove} />
                    </div>
                    <span className="slot-name">{info.short}</span>
                </>
            )}
            <SlotMeter item={effect} peak={(telemetry) => outputPeak(telemetry, effect.id)} />
        </div>
    );
}
