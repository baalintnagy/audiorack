import { turnOnOff } from '../format';
import { useEffect, useState, type HTMLAttributes, type ReactNode } from 'react';
import {
    defaultParams,
    withParams,
    EFFECT_INFO,
    HISTORY_EFFECTS,
    isParallelGroup,
    itemColor,
    itemInfo,
    type ChainItem,
    type Effect,
} from '../../shared/effects';
import { HistoryGapsContext } from '../display/history';
import { EFFECT_OVERVIEW, infoSubject } from '../hints/info';
import { EffectEditor } from '../editors';
import { ParallelEditor } from '../editors/ParallelEditor';
import { TelemetryContext, useFreezableTelemetry, useTelemetryStore } from '../telemetry';
import type { RackActions } from '../useRack';
import { ColorPicker } from './ColorPicker';
import { IconButton, Toggle } from './Controls';
import {
    ContinuousIcon,
    FlattenIcon,
    FreezeIcon,
    GripIcon,
    PinIcon,
    CloseIcon,
    PopOutIcon,
    PowerIcon,
    ResetIcon,
} from './icons';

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
type PanelPlacement =
    | {
          kind: 'rack';
          /** Selects the item when the panel is used, among several panels open at once. */
          onSelect?: () => void;
          onPopOut?: () => void;
          pin?: { pinned: boolean; onToggle: () => void };
          reorder?: PanelReorder;
      }
    | { kind: 'window' };

/**
 * An on/off button of a panel header, showing only its icon. Plain, it lights the icon in the
 * effect's color while on, as for pinning; with a `tint` it fills with that color instead, as
 * for the switches that change what the panel shows or plays, such as freeze and bypass.
 */
function PanelToggle({
    pressed,
    onChange,
    label,
    hint,
    info,
    tint,
    className,
    children,
}: {
    pressed: boolean;
    onChange: (pressed: boolean) => void;
    label: string;
    hint?: string;
    info: string;
    tint?: string;
    className?: string;
    children: ReactNode;
}) {
    if (tint) {
        return (
            <Toggle
                active={pressed}
                onChange={onChange}
                color={tint}
                label={label}
                title={hint}
                info={info}
                className={className ? `small ${className}` : 'small'}
            >
                {children}
            </Toggle>
        );
    }
    return (
        <IconButton
            small
            pressed={pressed}
            className="pin-button"
            label={label}
            hint={hint}
            info={info}
            onClick={() => onChange(!pressed)}
        >
            {children}
        </IconButton>
    );
}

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

function PanelHeader({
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

/**
 * Switches an effect's history displays between leaving a gap for the time they did not see,
 * such as while the page was hidden, and running on without one.
 */
function ContinuousButton({ effect, actions }: { effect: Effect; actions: RackActions }) {
    const continuous = effect.continuous === true;
    return (
        <PanelToggle
            pressed={continuous}
            onChange={(next) => actions.setContinuous(effect.id, next)}
            label="Run the history on without gaps"
            info="continuous"
            hint={`${turnOnOff('Measurement history', continuous)}\n${
                continuous
                    ? 'History runs on without gaps; click to leave a gap for time not shown'
                    : 'History leaves a gap for time not shown; click to run it on without gaps'
            }`}
        >
            <ContinuousIcon continuous={continuous} />
        </PanelToggle>
    );
}

/**
 * An effect's header and editor. An analyzer can be frozen from its header: its editor then gets
 * a telemetry store that holds still, so everything it shows stops on the last readings while
 * the engine, and any measurement such as loudness, carries on. An effect with history displays
 * can also make them run on without gaps from there.
 */
function EffectPanel({
    effect,
    placement,
    actions,
    frozen,
    onFreeze,
}: {
    effect: Effect;
    placement: PanelPlacement;
    actions: RackActions;
    frozen: boolean;
    onFreeze: (frozen: boolean) => void;
}) {
    const telemetry = useFreezableTelemetry(frozen, effect.id);
    // While this panel shows the effect, the engine measures it in detail.
    const source = useTelemetryStore();
    useEffect(() => source.watch(effect.id), [source, effect.id]);
    return (
        <>
            <PanelHeader item={effect} placement={placement} actions={actions}>
                {HISTORY_EFFECTS.has(effect.type) && (
                    <ContinuousButton effect={effect} actions={actions} />
                )}
                {EFFECT_INFO[effect.type].category === 'analyzer' && (
                    <PanelToggle
                        pressed={frozen}
                        onChange={onFreeze}
                        tint={itemColor(effect)}
                        label="Freeze"
                        info="freeze"
                        hint={`${turnOnOff('Freeze', frozen)}\nHold what the analyzer shows; it keeps measuring`}
                    >
                        <FreezeIcon />
                    </PanelToggle>
                )}
                <IconButton
                    small
                    label="Reset the settings to their defaults"
                    info="resetSettings"
                    onClick={() =>
                        actions.updateEffect(effect.id, (previous) =>
                            withParams(previous, defaultParams(previous.type)),
                        )
                    }
                >
                    <ResetIcon />
                </IconButton>
            </PanelHeader>
            <TelemetryContext.Provider value={telemetry}>
                <HistoryGapsContext.Provider value={effect.continuous !== true}>
                    <EffectEditor
                        key={effect.id}
                        effect={effect}
                        setParams={(patch) => actions.setParams(effect.id, patch)}
                    />
                </HistoryGapsContext.Provider>
            </TelemetryContext.Provider>
        </>
    );
}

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
