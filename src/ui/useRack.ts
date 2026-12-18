import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    canInsert,
    insertItem,
    mapEffect,
    mapGroup,
    moveItem as chainMoveItem,
    removeItem as chainRemoveItem,
    setColor as chainSetColor,
    setContinuous as chainSetContinuous,
    toggleBypass as chainToggleBypass,
    ungroup as chainUngroup,
    type ChainPosition,
} from '../shared/chain';
import type {
    ChainItem,
    Effect,
    EffectParamsMap,
    EffectType,
    ParallelGroup,
    RackState,
} from '../shared/effects';
import { normalizeRack } from '../shared/normalize';
import {
    loadSharedRack,
    resolveTabRack,
    setTabScope,
    sharedRackStore,
    tabRackStore,
    type RackScope,
    type RackStore,
} from '../shared/storage';
import type { Backend } from './backend';

const PUSH_INTERVAL_MS = 30;
const SAVE_DELAY_MS = 300;

export interface RackActions {
    setRack: (rack: RackState) => void;
    /**
     * Replaces the rack and saves and sends it at once rather than after the usual short wait,
     * for a page that may close right after, such as one moving to another view.
     */
    replaceRack: (rack: RackState) => void;
    update: (updater: (rack: RackState) => RackState) => void;
    updateEffect: (id: string, updater: (effect: Effect) => Effect) => void;
    setParams: <T extends EffectType>(id: string, patch: Partial<EffectParamsMap[T]>) => void;
    updateGroup: (id: string, updater: (group: ParallelGroup) => ParallelGroup) => void;
    toggleBypass: (id: string) => void;
    /** Sets the accent color of an item; undefined restores its default. */
    setColor: (id: string, color: string | undefined) => void;
    /** Makes an effect's history displays run on without gaps, or leave gaps again. */
    setContinuous: (id: string, continuous: boolean) => void;
    /** Inserts at `position` (default: end of the main chain); false when over the limits. */
    addItem: (item: ChainItem, position?: ChainPosition) => boolean;
    removeItem: (id: string) => void;
    moveItem: (id: string, position: ChainPosition) => void;
    ungroup: (id: string) => void;
    /** Switches between the shared rack and a rack of this tab's own. */
    setScope: (scope: RackScope) => Promise<void>;
}

interface RackModel {
    rack: RackState | undefined;
    scope: RackScope;
    /** Whether this page knows its tab, so the rack can be scoped to it. */
    canScopeToTab: boolean;
    actions: RackActions;
}

export function useRack(backend: Backend | undefined): RackModel {
    const [rack, setRackState] = useState<RackState>();
    const [scope, setScopeState] = useState<RackScope>('shared');
    const lastSaved = useRef('');
    const pushTimer = useRef<number | undefined>(undefined);
    const lastPush = useRef(0);
    const tabId = backend?.tabId !== undefined && backend.tabId >= 0 ? backend.tabId : undefined;
    const tabStore = useMemo(
        () => (tabId === undefined ? undefined : tabRackStore(tabId)),
        [tabId],
    );
    const store: RackStore = scope === 'tab' && tabStore ? tabStore : sharedRackStore;

    const show = useCallback((next: RackState, nextScope: RackScope) => {
        lastSaved.current = JSON.stringify(next);
        setScopeState(nextScope);
        setRackState(next);
    }, []);

    useEffect(() => {
        if (!backend) {
            return;
        }
        let cancelled = false;
        void (async () => {
            const loaded =
                tabId === undefined
                    ? { rack: await loadSharedRack(), scope: 'shared' as const }
                    : await resolveTabRack(tabId);
            if (!cancelled) {
                show(loaded.rack, loaded.scope);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [backend, tabId, show]);

    // Follow edits made in another window showing the same rack.
    useEffect(
        () =>
            store.subscribe((changed) => {
                if (!changed) {
                    // Another window returned this tab to the shared rack.
                    void loadSharedRack().then((shared) => show(shared, 'shared'));
                    return;
                }
                const serialized = JSON.stringify(changed);
                if (serialized !== lastSaved.current) {
                    lastSaved.current = serialized;
                    setRackState(changed);
                }
            }),
        [store, show],
    );

    // Push to the engine at a bounded rate, always delivering the final state.
    useEffect(() => {
        if (!rack || !backend) {
            return;
        }
        const push = () => {
            lastPush.current = performance.now();
            pushTimer.current = undefined;
            backend.pushRack(rack, scope);
        };
        window.clearTimeout(pushTimer.current);
        const wait = PUSH_INTERVAL_MS - (performance.now() - lastPush.current);
        if (wait <= 0) {
            push();
        } else {
            pushTimer.current = window.setTimeout(push, wait);
        }
    }, [rack, scope, backend]);

    useEffect(() => {
        if (!rack) {
            return;
        }
        const timer = window.setTimeout(() => {
            const serialized = JSON.stringify(rack);
            if (serialized !== lastSaved.current) {
                lastSaved.current = serialized;
                void store.save(rack);
            }
        }, SAVE_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [rack, store]);

    const update = useCallback((updater: (rack: RackState) => RackState) => {
        setRackState((previous) => (previous ? updater(previous) : previous));
    }, []);

    const updateChain = useCallback(
        (edit: (chain: ChainItem[]) => ChainItem[]) =>
            update((previous) => ({ ...previous, chain: edit(previous.chain) })),
        [update],
    );

    const updateEffect = useCallback(
        (id: string, updater: (effect: Effect) => Effect) =>
            updateChain((chain) => mapEffect(chain, id, updater)),
        [updateChain],
    );

    const setParams = useCallback(
        <T extends EffectType>(id: string, patch: Partial<EffectParamsMap[T]>) =>
            updateEffect(
                id,
                (effect) => ({ ...effect, params: { ...effect.params, ...patch } }) as Effect,
            ),
        [updateEffect],
    );

    const updateGroup = useCallback(
        (id: string, updater: (group: ParallelGroup) => ParallelGroup) =>
            updateChain((chain) => mapGroup(chain, id, updater)),
        [updateChain],
    );

    const toggleBypass = useCallback(
        (id: string) => updateChain((chain) => chainToggleBypass(chain, id)),
        [updateChain],
    );

    const setColor = useCallback(
        (id: string, color: string | undefined) =>
            updateChain((chain) => chainSetColor(chain, id, color)),
        [updateChain],
    );

    const setContinuous = useCallback(
        (id: string, continuous: boolean) =>
            updateChain((chain) => chainSetContinuous(chain, id, continuous)),
        [updateChain],
    );

    const addItem = useCallback(
        (item: ChainItem, position?: ChainPosition) => {
            if (!rack || !canInsert(rack.chain, item)) {
                return false;
            }
            updateChain((chain) => insertItem(chain, item, position ?? { index: chain.length }));
            return true;
        },
        [updateChain, rack],
    );

    const removeItem = useCallback(
        (id: string) => updateChain((chain) => chainRemoveItem(chain, id)),
        [updateChain],
    );

    const moveItem = useCallback(
        (id: string, position: ChainPosition) =>
            updateChain((chain) => chainMoveItem(chain, id, position)),
        [updateChain],
    );

    const ungroup = useCallback(
        (id: string) => updateChain((chain) => chainUngroup(chain, id)),
        [updateChain],
    );

    const setScope = useCallback(
        async (next: RackScope) => {
            if (!rack || tabId === undefined || next === scope) {
                return;
            }
            if (next === 'tab') {
                // Keep the shared rack as it is now, then give the tab a copy of it.
                if (JSON.stringify(rack) !== lastSaved.current) {
                    await store.save(rack);
                }
                show(rack, 'tab');
                await setTabScope(tabId, 'tab', rack);
                return;
            }
            const shared = await loadSharedRack();
            show(shared, 'shared');
            await setTabScope(tabId, 'shared', shared);
        },
        [rack, scope, store, tabId, show],
    );

    const setRack = useCallback((next: RackState) => setRackState(normalizeRack(next)), []);

    const replaceRack = useCallback(
        (next: RackState) => {
            const normalized = normalizeRack(next);
            lastSaved.current = JSON.stringify(normalized);
            setRackState(normalized);
            void store.save(normalized);
            backend?.pushRack(normalized, scope);
        },
        [store, backend, scope],
    );

    return {
        rack,
        scope,
        canScopeToTab: tabId !== undefined,
        actions: {
            setRack,
            replaceRack,
            update,
            updateEffect,
            setParams,
            updateGroup,
            toggleBypass,
            setColor,
            setContinuous,
            addItem,
            removeItem,
            moveItem,
            ungroup,
            setScope,
        },
    };
}
