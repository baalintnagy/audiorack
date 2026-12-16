import { useEffect, useRef, useState } from 'react';
import {
    countEffects,
    displayOrder,
    findItem,
    insertionPoint,
    isCustomPanelOrder,
    movePanel,
    panelOrder,
    type ChainPosition,
} from '../shared/chain';
import {
    SPECS,
    createEffect,
    createBandSplit,
    createParallelGroup,
    type ChainItem,
    type Effect,
    type EffectType,
} from '../shared/effects';
import { MAX_CHAIN_LENGTH } from '../shared/normalize';
import { createBackend, type Backend, type BackendStatus } from './backend';
import { AddMenu, type AddKind } from './components/AddMenu';
import { ChainStrip } from './components/ChainStrip';
import {
    AudioFileIcon,
    BypassIcon,
    PopOutIcon,
    PowerIcon,
    ResetOrderIcon,
    Segmented,
    SidePanelIcon,
    Toggle,
} from './components/Controls';
import { ItemPanel } from './components/ItemPanel';
import { Knob } from './components/Knob';
import { LevelMeter } from './components/Meters';
import { PresetMenu } from './components/PresetMenu';
import { ItemWindow } from './ItemWindow';
import { shortTabTitle } from './format';
import { pageParams } from './page';
import { TelemetryContext } from './telemetry';
import { useEngine } from './useEngine';
import { usePanelOrder } from './usePanelOrder';
import { usePanelPins } from './usePanelPins';
import { useReorder } from './useReorder';
import { useRack } from './useRack';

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

export function App() {
    const [backend, setBackend] = useState<Backend>();

    useEffect(() => {
        void createBackend().then(setBackend);
    }, []);

    if (!backend) {
        return <div className="loading">Loading rack…</div>;
    }
    // Only backends that can open item windows show them; elsewhere the page is the whole rack.
    const { itemId } = pageParams();
    if (itemId !== undefined && backend.popOutItem) {
        return <ItemWindow backend={backend} itemId={itemId} />;
    }
    return <RackWindow backend={backend} />;
}

/** Drag data type of a panel being moved in the side panel. */
const PANEL_DRAG_TYPE = 'application/x-audiorack-panel';

function RackWindow({ backend }: { backend: Backend }) {
    const { status, setStatus, store } = useEngine(backend);
    const { rack, scope, canScopeToTab, actions } = useRack(backend);
    const [busy, setBusy] = useState(false);
    // The capture button blinks when the window opens, until the blink ends or it is clicked.
    const [blink, setBlink] = useState(true);
    const [selectedId, setSelectedId] = useState<string>();
    // Counts picks in the chain strip, so picking the selected item again still scrolls to it.
    const [picks, setPicks] = useState(0);
    const fileInput = useRef<HTMLInputElement>(null);
    const isPopup = backend.kind === 'extension' && pageParams().tabId === undefined;
    const isSidePanel = pageParams().sidePanel === true;
    // Outside the extension there is no tab; the demo pins under a placeholder id. Every rack
    // window of the tab reads the pins, so presets can save and restore them, but only the side
    // panel shows them. A tab that has not pinned anything yet starts with every item pinned, and
    // items added to the rack start pinned.
    const {
        pins,
        toggle: togglePin,
        replace: replacePins,
        pin,
    } = usePanelPins(backend.tabId ?? -1, rack ? displayOrder(rack.chain) : []);
    // The side panel can stack its panels in an order of the tab's own, saved with presets too.
    const { order, replace: replaceOrder } = usePanelOrder(backend.tabId ?? -1);
    // The panel moved with the keyboard, to give its grip focus again in its new place.
    const refocus = useRef<string | undefined>(undefined);

    useEffect(() => {
        document.documentElement.classList.toggle('popup', isPopup);
        document.documentElement.classList.toggle('side-panel', isSidePanel);
    }, [isPopup, isSidePanel]);

    // With several panels open, scroll the one picked in the chain strip to the top, just below
    // the chain strip that stays at the top of the side panel.
    useEffect(() => {
        const main = document.querySelector<HTMLElement>('.main.stacked');
        if (selectedId === undefined || !main) {
            return;
        }
        const frame = main.querySelector<HTMLElement>('.chain-frame');
        main.style.setProperty('--chain-height', `${frame?.offsetHeight ?? 0}px`);
        main.querySelector(`.panel[data-item-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({
            block: 'start',
            behavior: 'smooth',
        });
    }, [selectedId, picks]);

    const chain = rack?.chain ?? [];
    const selected: ChainItem | undefined =
        (selectedId === undefined ? undefined : findItem(chain, selectedId)) ?? chain[0];

    // In the side panel, pinned items stay open with the selection placed among them, in chain
    // order or the tab's own. Panels there keep their stacked size even when only one is open.
    const known = (id: string) => findItem(chain, id) !== undefined;
    const pinnedIds = new Set(isSidePanel ? panelOrder(chain, pins) : []);
    const stacked = isSidePanel;
    const shownIds =
        pinnedIds.size > 0 ? panelOrder(chain, [...pinnedIds, selected?.id], order) : [];
    const panels: (ChainItem | undefined)[] =
        pinnedIds.size > 0 ? shownIds.map((id) => findItem(chain, id)) : [selected];
    const customOrder = isSidePanel && isCustomPanelOrder(chain, order);

    const reorder = useReorder(
        shownIds.length,
        (from, to) => replaceOrder(movePanel(chain, order, shownIds, from, to)),
        PANEL_DRAG_TYPE,
    );

    useEffect(() => {
        const id = refocus.current;
        refocus.current = undefined;
        if (id !== undefined) {
            document
                .querySelector<HTMLElement>(`.panel[data-item-id="${CSS.escape(id)}"] .panel-grip`)
                ?.focus();
        }
    }, [order]);

    if (!rack) {
        return <div className="loading">Loading rack…</div>;
    }

    const select = (id: string) => {
        setSelectedId(id);
        setPicks((count) => count + 1);
    };

    const add = (kind: AddKind, position?: ChainPosition) => {
        const groups: Record<string, () => ChainItem> = {
            parallel: () => createParallelGroup(),
            bandsplit: () => createBandSplit(),
        };
        const item: ChainItem = groups[kind]?.() ?? (createEffect(kind as EffectType) as Effect);
        if (actions.addItem(item, position ?? insertionPoint(rack.chain, item, selected?.id))) {
            setSelectedId(item.id);
            pin(item.id, known);
        }
    };

    const run = async (action: () => Promise<BackendStatus>) => {
        setBusy(true);
        try {
            setStatus(await action());
        } finally {
            setBusy(false);
        }
    };

    return (
        <TelemetryContext.Provider value={store}>
            <div className={`app ${rack.bypass ? 'rack-bypassed' : ''}`}>
                <header className="header">
                    <div className="header-row">
                        <div className="brand">
                            <Logo />
                            <span className="brand-name">
                                Audio<strong>Rack</strong>
                            </span>
                        </div>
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
                        {canScopeToTab && (
                            <div className="scope-switch">
                                <Segmented
                                    value={scope}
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
                                    onChange={(next) => void actions.setScope(next)}
                                />
                            </div>
                        )}
                        {backend.loadFile && (
                            <>
                                <button
                                    type="button"
                                    className="ghost icon header-load"
                                    onClick={() => fileInput.current?.click()}
                                    title="Play an audio file"
                                    aria-label="Play an audio file"
                                >
                                    <AudioFileIcon />
                                </button>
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
                        )}
                        {status.error && (
                            <span className="status-error" title={status.error}>
                                {status.error}
                            </span>
                        )}
                        <div className="header-spacer" />
                        {!isSidePanel && backend.dockToSidePanel && (
                            <button
                                type="button"
                                className="ghost icon header-window"
                                onClick={() => backend.dockToSidePanel?.()}
                                title="Dock in the side panel"
                                aria-label="Dock in the side panel"
                            >
                                <SidePanelIcon />
                            </button>
                        )}
                        {customOrder && (
                            <button
                                type="button"
                                className="ghost icon header-window"
                                onClick={() => replaceOrder([])}
                                title="Reset the panel order to the chain order"
                                aria-label="Reset the panel order to the chain order"
                            >
                                <ResetOrderIcon />
                            </button>
                        )}
                        {(isPopup || isSidePanel) && backend.popOut && (
                            <button
                                type="button"
                                className="ghost icon header-window"
                                onClick={() => backend.popOut?.()}
                                title="Open in a larger window"
                                aria-label="Open in a larger window"
                            >
                                <PopOutIcon />
                            </button>
                        )}
                    </div>
                    <div className="header-row">
                        <PresetMenu
                            rack={rack}
                            layout={{ pins, order }}
                            onLoad={(next, layout) => {
                                actions.setRack(next);
                                replacePins(layout.pins);
                                replaceOrder(layout.order);
                            }}
                        />
                        <div className="header-separator" aria-hidden="true" />
                        <AddMenu
                            variant="header"
                            disabled={countEffects(rack.chain) >= MAX_CHAIN_LENGTH}
                            disabledReason={`The rack holds up to ${MAX_CHAIN_LENGTH} effects`}
                            onAdd={(kind) => add(kind)}
                        />
                        <div className="header-spacer" />
                        <Toggle
                            className="bypass-all"
                            active={rack.bypass}
                            onChange={(bypass) =>
                                actions.update((previous) => ({ ...previous, bypass }))
                            }
                            color="#ff5e7a"
                            title="Bypass the whole rack to compare with the unprocessed signal"
                        >
                            <BypassIcon />
                        </Toggle>
                    </div>
                </header>
                <div className="body">
                    <main
                        className={`main ${stacked ? 'stacked' : ''} ${reorder.dragging ? 'reordering' : ''}`}
                    >
                        <ChainStrip
                            chain={rack.chain}
                            selectedId={selected?.id}
                            pinnedIds={pinnedIds}
                            full={countEffects(rack.chain) >= MAX_CHAIN_LENGTH}
                            handlers={{
                                onSelect: select,
                                onToggle: actions.toggleBypass,
                                onRemove: actions.removeItem,
                                onMove: actions.moveItem,
                                onAdd: add,
                            }}
                        />
                        {panels.map((item, index) => (
                            <ItemPanel
                                key={item?.id ?? 'empty'}
                                item={item}
                                selected={
                                    pinnedIds.size > 0 && item !== undefined && item === selected
                                }
                                placement={{
                                    kind: 'rack',
                                    onPopOut:
                                        backend.popOutItem && item
                                            ? () => void backend.popOutItem?.(item.id)
                                            : undefined,
                                    pin:
                                        isSidePanel && item
                                            ? {
                                                  pinned: pins.includes(item.id),
                                                  onToggle: () => togglePin(item.id, known),
                                              }
                                            : undefined,
                                    reorder:
                                        isSidePanel && item && shownIds.length > 1
                                            ? {
                                                  grip: {
                                                      ...reorder.sourceProps(
                                                          index,
                                                          item.id,
                                                          (grip) => grip.closest('.panel-header'),
                                                      ),
                                                      onKeyDown: (event) => {
                                                          if (reorder.keyMove(event, index)) {
                                                              refocus.current = item.id;
                                                          }
                                                      },
                                                  },
                                                  target: reorder.targetProps(index),
                                                  marker: reorder.marker(index),
                                              }
                                            : undefined,
                                }}
                                actions={actions}
                                hint={
                                    index > 0 || status.active
                                        ? undefined
                                        : backend.kind === 'local'
                                          ? 'Press “Play demo” to hear the rack'
                                          : 'Press “Process tab” to route this tab through the rack'
                                }
                            />
                        ))}
                    </main>
                    <aside className="master">
                        <div className="master-meters">
                            <LevelMeter
                                label="IN"
                                source={(telemetry) => ({
                                    peak: telemetry.meters.inputPeak,
                                    rms: telemetry.meters.inputRms,
                                })}
                            />
                            <LevelMeter
                                label="OUT"
                                source={(telemetry) => ({
                                    peak: telemetry.meters.outputPeak,
                                    rms: telemetry.meters.outputRms,
                                })}
                            />
                        </div>
                        <Knob
                            spec={SPECS.masterDb}
                            label="Input"
                            value={rack.inputDb}
                            size={60}
                            onChange={(inputDb) =>
                                actions.update((previous) => ({ ...previous, inputDb }))
                            }
                        />
                        <Knob
                            spec={SPECS.masterDb}
                            label="Output"
                            value={rack.outputDb}
                            size={60}
                            onChange={(outputDb) =>
                                actions.update((previous) => ({ ...previous, outputDb }))
                            }
                        />
                    </aside>
                </div>
            </div>
        </TelemetryContext.Provider>
    );
}
