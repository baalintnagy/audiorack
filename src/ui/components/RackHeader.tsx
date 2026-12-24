import { countEffects } from '../../shared/chain';
import type { RackState } from '../../shared/effects';
import { MAX_CHAIN_LENGTH } from '../../shared/normalize';
import type { RackScope } from '../../shared/storage';
import type { Backend, BackendStatus } from '../backend';
import { turnOnOff } from '../format';
import type { RackActions } from '../useRack';
import { AddMenu, type AddKind } from './AddMenu';
import { Toggle } from './Controls';
import { AudioFileButton } from './header/AudioFileButton';
import { Brand } from './header/Brand';
import { CaptureButton } from './header/CaptureButton';
import { HintsButton } from './header/HintsButton';
import type { RunAction } from './header/runAction';
import { ScopeSwitch } from './header/ScopeSwitch';
import { StackButtons, type StackTransfer } from './header/StackButtons';
import { WindowButtons, type WindowKind } from './header/WindowButtons';
import { PowerIcon } from './icons';
import { PresetMenu, type PanelLayout } from './PresetMenu';

/** The tab's panel pins and order, which presets save and restore, and how to change them. */
interface PanelLayoutState extends PanelLayout {
    replacePins: (pins: string[]) => void;
    replaceOrder: (order: string[]) => void;
    customOrder: boolean;
}

/**
 * The top of a rack window: processing, the tab's rack scope, files, hints, copying the
 * stack and moving the window, then presets, adding effects and bypassing the whole rack.
 */
export function RackHeader({
    backend,
    engine: { status, busy, run },
    rack,
    actions,
    scope,
    stack,
    layout,
    window,
    onAdd,
}: {
    backend: Backend;
    engine: { status: BackendStatus; busy: boolean; run: RunAction };
    rack: RackState;
    actions: RackActions;
    /** The tab's rack scope, if it can have one of its own. */
    scope: RackScope | undefined;
    stack: StackTransfer;
    layout: PanelLayoutState;
    window: WindowKind;
    onAdd: (kind: AddKind) => void;
}) {
    return (
        <header className="header">
            <div className="header-row">
                <Brand />
                <CaptureButton backend={backend} status={status} busy={busy} run={run} />
                {scope !== undefined && (
                    <ScopeSwitch scope={scope} onChange={(next) => void actions.setScope(next)} />
                )}
                {backend.loadFile && <AudioFileButton backend={backend} run={run} />}
                {status.error && (
                    <span className="status-error" title={status.error}>
                        {status.error}
                    </span>
                )}
                <div className="header-spacer" />
                <div className="header-tools">
                    <HintsButton />
                    <div className="header-separator" aria-hidden="true" />
                    <StackButtons stack={stack} busy={busy} />
                    <WindowButtons
                        backend={backend}
                        window={window}
                        customOrder={layout.customOrder}
                        onResetOrder={() => layout.replaceOrder([])}
                    />
                </div>
            </div>
            <div className="header-row">
                <PresetMenu
                    rack={rack}
                    layout={{ pins: layout.pins, order: layout.order }}
                    onLoad={(next, loaded) => {
                        actions.setRack(next);
                        layout.replacePins(loaded.pins);
                        layout.replaceOrder(loaded.order);
                    }}
                />
                <div className="header-separator" aria-hidden="true" />
                <AddMenu
                    variant="header"
                    disabled={countEffects(rack.chain) >= MAX_CHAIN_LENGTH}
                    disabledReason={`The rack holds up to ${MAX_CHAIN_LENGTH} effects`}
                    onAdd={onAdd}
                />
                <div className="header-spacer" />
                <Toggle
                    className="bypass-all"
                    active={rack.bypass}
                    onChange={(bypass) => actions.update((previous) => ({ ...previous, bypass }))}
                    color="#ff5e7a"
                    info="bypassAll"
                    title={`${turnOnOff('Bypass', rack.bypass)}\nTurns off all rack effects and keeps their settings.`}
                >
                    <PowerIcon />
                </Toggle>
            </div>
        </header>
    );
}
