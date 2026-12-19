import { useRef, useState } from 'react';
import { countEffects } from '../../shared/chain';
import type { RackState } from '../../shared/effects';
import { MAX_CHAIN_LENGTH } from '../../shared/normalize';
import type { RackScope, WindowLayout } from '../../shared/storage';
import type { Backend, BackendStatus } from '../backend';
import { shortTabTitle, turnOnOff } from '../format';
import type { RackActions } from '../useRack';
import { AddMenu, type AddKind } from './AddMenu';
import {
    AudioFileIcon,
    CheckIcon,
    CopyIcon,
    IconButton,
    PasteIcon,
    PopOutIcon,
    PowerIcon,
    ResetOrderIcon,
    Segmented,
    SidePanelIcon,
    SideBySideIcon,
    StackedPanelsIcon,
    Toggle,
} from './Controls';
import { PresetMenu } from './PresetMenu';

function Logo() {
    return (
        <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
            <defs>
                <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#ffb347" />
                    <stop offset="1" stopColor="#ff5e7a" />
                </linearGradient>
            </defs>
            <rect x="1" y="1" width="30" height="30" rx="8" fill="#1a1e25" />
            <rect
                x="1"
                y="1"
                width="30"
                height="30"
                rx="8"
                fill="none"
                stroke="url(#logo-gradient)"
                strokeWidth="2"
            />
            <path
                d="M6 19 C9 19 9 9 12 9 S15 23 18 23 S21 13 24 13 S26 16 27 16"
                fill="none"
                stroke="url(#logo-gradient)"
                strokeWidth="2.4"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** A single browser tab. */
function ThisTabIcon() {
    return (
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <path
                d="M1.5 13.5V5.5h5l1-2h3.5v2h3.5v8z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** A stack of browser tabs. */
function AllTabsIcon() {
    return (
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <path
                d="M1.5 14.5v-6h4l.8-1.5h3v1.5h3v6z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
            <path
                d="M3.5 5V3.5h3l.8-1.5h3v1.5h4.2V11H13.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
        </svg>
    );
}

/** Runs a backend action that reports the new status, such as starting or stopping. */
type RunAction = (action: () => Promise<BackendStatus>) => Promise<void>;

/**
 * Starts and stops processing. It blinks when the window opens, until the blink ends or it is
 * clicked.
 */
function CaptureButton({
    backend,
    status,
    busy,
    run,
}: {
    backend: Backend;
    status: BackendStatus;
    busy: boolean;
    run: RunAction;
}) {
    const [blink, setBlink] = useState(true);
    return (
        <button
            type="button"
            className={`capture ${status.active ? 'on' : ''} ${blink ? 'blink' : ''}`}
            disabled={busy}
            onAnimationEnd={() => setBlink(false)}
            onClick={() => {
                setBlink(false);
                void run(() => (status.active ? backend.stop() : backend.start()));
            }}
            title={`${status.active ? 'Stop processing' : 'Process the audio of this tab'}${status.label ? `: ${status.label}` : ''}`}
            data-info={backend.kind === 'local' ? 'captureDemo' : 'capture'}
        >
            <PowerIcon />
            <span className="capture-text">
                <span className="capture-state">
                    {status.active
                        ? 'Processing'
                        : backend.kind === 'local'
                          ? 'Play demo'
                          : 'Process tab'}
                </span>
                <span className="capture-label">{shortTabTitle(status.label)}</span>
            </span>
        </button>
    );
}

/** Switches the tab between a rack of its own and the rack shared by all tabs. */
function ScopeSwitch({
    scope,
    onChange,
}: {
    scope: RackScope;
    onChange: (scope: RackScope) => void;
}) {
    return (
        <div className="scope-switch">
            <Segmented
                value={scope}
                info="scope"
                options={[
                    {
                        value: 'tab',
                        label: 'This tab',
                        icon: <ThisTabIcon />,
                        title: 'This tab: a rack of its own, started from a copy of the All tabs rack',
                    },
                    {
                        value: 'shared',
                        label: 'All tabs',
                        icon: <AllTabsIcon />,
                        title: 'All tabs: follow the rack shared by every tab set to it',
                    },
                ]}
                onChange={onChange}
            />
        </div>
    );
}

/** Plays an audio file chosen from disk through the rack. */
function AudioFileButton({ backend, run }: { backend: Backend; run: RunAction }) {
    const fileInput = useRef<HTMLInputElement>(null);
    return (
        <>
            <IconButton
                className="header-load"
                label="Play an audio file"
                info="audioFile"
                onClick={() => fileInput.current?.click()}
            >
                <AudioFileIcon />
            </IconButton>
            <input
                ref={fileInput}
                type="file"
                accept="audio/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file && backend.loadFile) {
                        void run(() => backend.loadFile!(file));
                    }
                    event.target.value = '';
                }}
            />
        </>
    );
}

/** Copying and pasting the whole stack, here or in another tab. */
interface StackTransfer {
    done: 'copy' | 'paste' | undefined;
    available: boolean;
    copy: () => void;
    paste: () => void;
}

function StackButtons({ stack, busy }: { stack: StackTransfer; busy: boolean }) {
    return (
        <div className="header-actions">
            <IconButton
                className="header-window"
                label="Copy the stack"
                info="copyStack"
                hint={
                    stack.done === 'copy'
                        ? 'Copied'
                        : 'Copy the stack\nThe effects with their settings and on/off, the panel pins and whether this tab is processing'
                }
                onClick={stack.copy}
            >
                {stack.done === 'copy' ? <CheckIcon /> : <CopyIcon />}
            </IconButton>
            <IconButton
                className="header-window"
                label="Paste the copied stack"
                info="pasteStack"
                hint={
                    stack.done === 'paste'
                        ? 'Pasted'
                        : stack.available
                          ? 'Paste the copied stack\nReplaces this rack, its panel pins and whether this tab is processing'
                          : 'Nothing copied yet: copy a stack here or in another tab first'
                }
                disabled={!stack.available || busy}
                onClick={stack.paste}
            >
                {stack.done === 'paste' ? <CheckIcon /> : <PasteIcon />}
            </IconButton>
        </div>
    );
}

/** Where a rack window is shown, and how it lays out its panels. */
interface WindowKind {
    isPopup: boolean;
    isSidePanel: boolean;
    /** How the panels are laid out; always stacked in the side panel. */
    layout: WindowLayout;
    /** The layouts besides one panel at a time that this window can switch to. */
    layouts: readonly Exclude<WindowLayout, 'single'>[];
    /** Switches to a layout, or back to one panel at a time for the one already shown. */
    onLayout: (layout: WindowLayout) => void;
}

/** The button of each layout a window can switch to, as `layouts` lists them. */
const LAYOUT_BUTTONS = {
    stacked: {
        icon: <StackedPanelsIcon />,
        label: 'Stack the pinned panels',
        hint: 'Stack the pinned panels\nAll pinned panels one below another, as in the side panel',
    },
    row: {
        icon: <SideBySideIcon />,
        label: 'Set the pinned panels side by side',
        hint: 'Set the pinned panels side by side\nAll pinned panels in a row that scrolls sideways',
    },
};

/** The hint of a layout button while its layout is shown. */
const BACK_TO_SINGLE = 'Show one panel at a time\nThe panel of the item picked in the chain';

/**
 * Moving the rack between the side panel and a window, laying out its panels outside the side
 * panel, and resetting the panel order.
 */
function WindowButtons({
    backend,
    window: { isPopup, isSidePanel, layout, layouts, onLayout },
    customOrder,
    onResetOrder,
}: {
    backend: Backend;
    window: WindowKind;
    customOrder: boolean;
    onResetOrder: () => void;
}) {
    const shown =
        layouts.length > 0 ||
        (!isSidePanel && backend.dockToSidePanel !== undefined) ||
        customOrder ||
        ((isPopup || isSidePanel) && backend.popOut !== undefined);
    if (!shown) {
        return null;
    }
    return (
        <>
            <div className="header-separator" aria-hidden="true" />
            <div className="header-actions">
                {layouts.map((option) => (
                    <IconButton
                        key={option}
                        className="header-window"
                        label={LAYOUT_BUTTONS[option].label}
                        hint={layout === option ? BACK_TO_SINGLE : LAYOUT_BUTTONS[option].hint}
                        info={option === 'row' ? 'layoutRow' : 'layoutStacked'}
                        pressed={layout === option}
                        onClick={() => onLayout(option)}
                    >
                        {LAYOUT_BUTTONS[option].icon}
                    </IconButton>
                ))}
                {!isSidePanel && backend.dockToSidePanel && (
                    <IconButton
                        className="header-window"
                        label="Dock in the side panel"
                        info="dock"
                        onClick={() => backend.dockToSidePanel?.()}
                    >
                        <SidePanelIcon />
                    </IconButton>
                )}
                {customOrder && (
                    <IconButton
                        className="header-window"
                        label="Reset the panel order to the chain order"
                        info="resetOrder"
                        onClick={onResetOrder}
                    >
                        <ResetOrderIcon />
                    </IconButton>
                )}
                {(isPopup || isSidePanel) && backend.popOut && (
                    <IconButton
                        className="header-window"
                        label="Open in a larger window"
                        info="popOutWindow"
                        onClick={() => void backend.popOut?.()}
                    >
                        <PopOutIcon />
                    </IconButton>
                )}
            </div>
        </>
    );
}

/** The panel pins and panel order of the tab, which presets save and restore. */
export interface PanelLayout {
    pins: string[];
    order: string[];
    replacePins: (pins: string[]) => void;
    replaceOrder: (order: string[]) => void;
    customOrder: boolean;
}

/**
 * The top of a rack window: processing, the tab's rack scope, files, copying the stack and
 * moving the window, then presets, adding effects and bypassing the whole rack.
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
    layout: PanelLayout;
    window: WindowKind;
    onAdd: (kind: AddKind) => void;
}) {
    return (
        <header className="header">
            <div className="header-row">
                <div className="brand">
                    <Logo />
                    <span className="brand-name">
                        Audio<strong>Rack</strong>
                    </span>
                </div>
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
                <StackButtons stack={stack} busy={busy} />
                <WindowButtons
                    backend={backend}
                    window={window}
                    customOrder={layout.customOrder}
                    onResetOrder={() => layout.replaceOrder([])}
                />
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
                    title={`${turnOnOff('Bypass', rack.bypass)}\nBypass the whole rack to compare with the unprocessed signal`}
                >
                    <PowerIcon />
                </Toggle>
            </div>
        </header>
    );
}
