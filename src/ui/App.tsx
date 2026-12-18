import { useEffect, useState } from 'react';
import { countEffects, insertionPoint, type ChainPosition } from '../shared/chain';
import {
    createEffect,
    isEffectType,
    createBandSplit,
    createParallelGroup,
    type ChainItem,
    type Effect,
    type EffectType,
} from '../shared/effects';
import { MAX_CHAIN_LENGTH } from '../shared/normalize';
import { presetPanelOrder, presetPins, type RackView } from '../shared/storage';
import { createBackend, type Backend, type BackendStatus } from './backend';
import { type AddKind } from './components/AddMenu';
import { ChainStrip } from './components/ChainStrip';
import { ItemPanel } from './components/ItemPanel';
import { MasterStrip } from './components/MasterStrip';
import { RackHeader } from './components/RackHeader';
import { ItemWindow } from './ItemWindow';
import { pageParams } from './page';
import { TelemetryContext } from './telemetry';
import { useCopiedStack } from './useCopiedStack';
import { useEngine } from './useEngine';
import { useRack } from './useRack';
import { useRackPanels } from './useRackPanels';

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

function RackWindow({ backend }: { backend: Backend }) {
    const { status, setStatus, store } = useEngine(backend);
    const { rack, scope, canScopeToTab, actions } = useRack(backend);
    const [busy, setBusy] = useState(false);
    const isPopup = backend.kind === 'extension' && pageParams().tabId === undefined;
    const isSidePanel = pageParams().sidePanel === true;
    const layout = useRackPanels(backend.tabId ?? -1, rack, isSidePanel);
    const { selected, pinnedIds, shownIds, reorder, pins, order } = layout;
    // A stack copied here or in any other rack window, to paste.
    const stack = useCopiedStack();

    useEffect(() => {
        document.documentElement.classList.toggle('popup', isPopup);
        document.documentElement.classList.toggle('side-panel', isSidePanel);
    }, [isPopup, isSidePanel]);

    if (!rack) {
        return <div className="loading">Loading rack…</div>;
    }

    const add = (kind: AddKind, position?: ChainPosition) => {
        const groups: Record<Exclude<AddKind, EffectType>, () => ChainItem> = {
            parallel: () => createParallelGroup(),
            bandsplit: () => createBandSplit(),
        };
        // A new effect of any one type is an `Effect`, which TypeScript cannot see for a union.
        const item: ChainItem = isEffectType(kind)
            ? (createEffect(kind) as Effect)
            : groups[kind]();
        if (actions.addItem(item, position ?? insertionPoint(rack.chain, item, selected?.id))) {
            layout.setSelectedId(item.id);
            layout.pin(item.id, layout.known);
        }
    };

    /** Where this rack is shown, which a copy takes along; none outside the extension. */
    const view: RackView | undefined =
        backend.kind !== 'extension'
            ? undefined
            : isSidePanel
              ? 'sidePanel'
              : isPopup
                ? 'popup'
                : 'window';

    /**
     * Copies the whole stack: the rack, its pins and panel order, whether it processes and the
     * view it is shown in.
     */
    const copyStack = () =>
        void stack.copy({
            rack,
            pins: presetPins(rack, pins),
            order: presetPanelOrder(rack, order),
            processing: status.active,
            ...(view ? { view } : {}),
        });

    /**
     * Replaces this stack with the copied one, starts or stops processing to match, and moves to
     * the view it was copied from: the side panel, or a window of its own. Nothing here waits
     * before the move, which the side panel only allows within the click. A popup cannot be
     * opened from a page, so a stack copied in one stays in the view it is pasted into.
     */
    const pasteStack = () => {
        const copied = stack.paste();
        if (!copied) {
            return;
        }
        actions.replaceRack(copied.rack);
        layout.replacePins(copied.pins);
        layout.replaceOrder(copied.order);
        layout.setSelectedId(undefined);
        if (copied.processing !== status.active) {
            void run(() => (copied.processing ? backend.start() : backend.stop()));
        }
        if (copied.view === view) {
            return;
        }
        if (copied.view === 'sidePanel') {
            backend.dockToSidePanel?.();
        } else if (copied.view === 'window') {
            void backend.popOut?.();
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
                <RackHeader
                    backend={backend}
                    engine={{ status, busy, run }}
                    rack={rack}
                    actions={actions}
                    scope={canScopeToTab ? scope : undefined}
                    stack={{
                        done: stack.done,
                        available: stack.available,
                        copy: copyStack,
                        paste: pasteStack,
                    }}
                    layout={layout}
                    window={{ isPopup, isSidePanel }}
                    onAdd={(kind) => add(kind)}
                />
                <div className="body">
                    <main
                        className={`main ${layout.stacked ? 'stacked' : ''} ${reorder.dragging ? 'reordering' : ''}`}
                    >
                        <ChainStrip
                            chain={rack.chain}
                            selectedId={selected?.id}
                            pinnedIds={pinnedIds}
                            full={countEffects(rack.chain) >= MAX_CHAIN_LENGTH}
                            handlers={{
                                onSelect: layout.select,
                                onToggle: actions.toggleBypass,
                                onRemove: actions.removeItem,
                                onMove: actions.moveItem,
                                onAdd: add,
                            }}
                        />
                        {layout.panels.map((item, index) => (
                            <ItemPanel
                                key={item?.id ?? 'empty'}
                                item={item}
                                selected={
                                    pinnedIds.size > 0 && item !== undefined && item === selected
                                }
                                placement={{
                                    kind: 'rack',
                                    onSelect:
                                        pinnedIds.size > 0 && item
                                            ? () => layout.selectInPlace(item.id)
                                            : undefined,
                                    onPopOut:
                                        backend.popOutItem && item
                                            ? () => void backend.popOutItem?.(item.id)
                                            : undefined,
                                    pin:
                                        isSidePanel && item
                                            ? {
                                                  pinned: pins.includes(item.id),
                                                  onToggle: () =>
                                                      layout.togglePin(item.id, layout.known),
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
                                                              layout.refocusAfterMove(item.id);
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
                    <MasterStrip rack={rack} actions={actions} />
                </div>
            </div>
        </TelemetryContext.Provider>
    );
}
