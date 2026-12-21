import { useRef } from 'react';
import { itemColor, type ChainItem } from '../../../shared/effects';
import type { Telemetry } from '../../../shared/messages';
import { gainToDbValue } from '../../format';
import { css } from '../../graph';
import { useCanvas } from '../../useCanvas';
import { RemoveButton } from '../Controls';
import { PinIcon, PowerIcon } from '../icons';
import { clamp } from '../../../dsp/util';

/** Marks an item pinned open among the stacked panels. */
export function PinBadge() {
    return (
        <span className="slot-pin" title="Pinned open among the stacked panels" data-info="pin">
            <PinIcon pinned />
        </span>
    );
}

/** The lowest level a slot's meter shows, in dBFS; it fills up to 0 dBFS. */
const METER_FLOOR_DB = -60;

/** How fast a slot's level falls back, in dB per telemetry frame, like a peak meter. */
const METER_FALL_DB = 1.5;

/**
 * A card's meter: the level of the item's own output, in its color. A bypassed item has no
 * readings, so its meter empties.
 */
export function SlotMeter({
    item,
    peak,
    className = 'slot-activity',
}: {
    item: ChainItem;
    /** The item's output peak, linear. */
    peak: (telemetry: Telemetry) => number;
    className?: string;
}) {
    const shown = useRef(METER_FLOOR_DB);
    const ref = useCanvas(
        ({ ctx, width, height, telemetry, live, ticks }) => {
            if (!telemetry) {
                shown.current = METER_FLOOR_DB;
            } else if (live) {
                const levelDb = gainToDbValue(peak(telemetry));
                shown.current = Math.max(levelDb, shown.current - METER_FALL_DB * ticks);
            }
            ctx.fillStyle = css('--meter-bg');
            ctx.fillRect(0, 0, width, height);
            const level = clamp(1 - shown.current / METER_FLOOR_DB, 0, 1);
            ctx.fillStyle = itemColor(item);
            ctx.fillRect(0, 0, width * level, height);
        },
        [item.id, item.color],
    );
    return <canvas ref={ref} className={className} title="Output level" data-info="slotMeter" />;
}

export function PowerButton({
    item,
    label,
    onToggle,
}: {
    item: ChainItem;
    label: string;
    onToggle: (id: string) => void;
}) {
    return (
        <button
            type="button"
            className={`slot-power ${item.bypass ? '' : 'on'}`}
            aria-label={item.bypass ? `Enable ${label}` : `Bypass ${label}`}
            aria-pressed={!item.bypass}
            data-info="slotPower"
            onClick={(event) => {
                event.stopPropagation();
                onToggle(item.id);
            }}
        >
            <PowerIcon />
        </button>
    );
}

/** The slot's remove cross; clicking it does not also select the slot. */
export function SlotRemove({
    item,
    label,
    onRemove,
}: {
    item: ChainItem;
    label: string;
    onRemove: (id: string) => void;
}) {
    return (
        <RemoveButton
            label={`Remove ${label}`}
            onClick={(event) => {
                event.stopPropagation();
                onRemove(item.id);
            }}
        />
    );
}
