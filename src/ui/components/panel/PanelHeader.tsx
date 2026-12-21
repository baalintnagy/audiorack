import { turnOnOff } from '../../format';
import type { ReactNode } from 'react';
import { itemInfo, type ChainItem } from '../../../shared/effects';
import { EFFECT_OVERVIEW } from '../../hints/info';
import type { RackActions } from '../../useRack';
import { ColorPicker } from '../ColorPicker';
import { IconButton } from '../Controls';
import { GripIcon, PinIcon, CloseIcon, PopOutIcon, PowerIcon } from '../icons';
import type { PanelPlacement } from './placement';
import { PanelToggle } from './PanelToggle';

function WindowControls({
    item,
    placement,
    actions,
}: {
    item: ChainItem;
    placement: PanelPlacement;
    actions: RackActions;
}) {
    const bypass = (
        <PanelToggle
            pressed={item.bypass}
            onChange={() => actions.toggleBypass(item.id)}
            tint="#ff5e7a"
            className="danger-toggle"
            label="Bypass"
            hint={`${turnOnOff('Bypass', item.bypass)}\nTurns off this effect and keeps its settings.`}
            info="bypass"
        >
            <PowerIcon />
        </PanelToggle>
    );
    if (placement.kind === 'window') {
        return bypass;
    }
    const { pin, onPopOut } = placement;
    const pinLabel = pin?.pinned ? 'Unpin from the stacked panels' : 'Pin to the stacked panels';
    return (
        <>
            {bypass}
            {onPopOut && (
                <IconButton
                    small
                    label="Open in a window of its own"
                    info="popOut"
                    onClick={onPopOut}
                >
                    <PopOutIcon />
                </IconButton>
            )}
            {pin && (
                <PanelToggle
                    pressed={pin.pinned}
                    onChange={pin.onToggle}
                    label={pinLabel}
                    info="pin"
                >
                    <PinIcon pinned={pin.pinned} />
                </PanelToggle>
            )}
            <IconButton
                small
                className="panel-remove"
                label={`Remove ${itemInfo(item).label}`}
                hint={`Remove ${itemInfo(item).label} from the rack`}
                info="remove"
                onClick={() => actions.removeItem(item.id)}
            >
                <CloseIcon size={12} box={20} />
            </IconButton>
        </>
    );
}

export function PanelHeader({
    item,
    placement,
    actions,
    children,
}: {
    item: ChainItem;
    placement: PanelPlacement;
    actions: RackActions;
    children: ReactNode;
}) {
    const info = itemInfo(item);
    const reorder = placement.kind === 'rack' ? placement.reorder : undefined;
    return (
        <div className="panel-header">
            {reorder && (
                <IconButton
                    small
                    className="panel-grip"
                    label={`Move the ${info.label} panel`}
                    hint="Changes the order of the panels"
                    info="grip"
                    {...reorder.grip}
                >
                    <GripIcon />
                </IconButton>
            )}
            <ColorPicker
                color={item.color}
                fallback={info.color}
                onChange={(color) => actions.setColor(item.id, color)}
            />
            <span
                className="panel-title"
                title={`${info.label}\n${info.description}`}
                data-info={EFFECT_OVERVIEW}
            >
                {info.label}
            </span>
            <span className="panel-description">{info.description}</span>
            {item.bypass && <span className="badge">Bypassed</span>}
            <div className="header-spacer" />
            <div className="panel-actions">
                {children}
                <WindowControls item={item} placement={placement} actions={actions} />
            </div>
        </div>
    );
}
