// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createEffect, createParallelGroup, defaultRack, type Effect } from '../src/shared/effects';
import {
    copiedStackStore,
    forgetTab,
    loadUserPresets,
    normalizeCopiedStack,
    panelOrderStore,
    panelPinsStore,
    presetPanelOrder,
    presetPins,
    resolveTabRack,
    saveUserPresets,
    setTabScope,
    sharedRackStore,
    tabRackStore,
    windowLayoutStore,
} from '../src/shared/storage';

describe('rack storage', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it('gives each tab its own copy of the shared rack by default', async () => {
        const shared = { ...defaultRack(), inputDb: 2 };
        await sharedRackStore.save(shared);
        expect(await resolveTabRack(7)).toEqual({ rack: shared, scope: 'tab' });

        // Later changes to the shared rack do not reach a tab that already has its copy.
        await sharedRackStore.save({ ...shared, inputDb: 5 });
        expect((await resolveTabRack(7)).rack.inputDb).toBe(2);
        expect((await resolveTabRack(8)).rack.inputDb).toBe(5);
    });

    it('lets a tab follow the shared rack and switch back to its own', async () => {
        const shared = { ...defaultRack(), inputDb: 2 };
        await sharedRackStore.save(shared);
        await setTabScope(7, 'shared', shared);
        expect(await resolveTabRack(7)).toEqual({ rack: shared, scope: 'shared' });
        expect(await tabRackStore(7).load()).toBeUndefined();

        const own = { ...defaultRack(), chain: [createParallelGroup()] };
        await setTabScope(7, 'tab', own);
        expect(await resolveTabRack(7)).toEqual({ rack: own, scope: 'tab' });

        await setTabScope(7, 'shared', shared);
        await forgetTab(7);
        expect((await resolveTabRack(7)).scope).toBe('tab');
    });

    it('validates stored racks', async () => {
        sessionStorage.setItem('audiorack:tabRack:3', JSON.stringify({ chain: [{ type: 'x' }] }));
        const { rack, scope } = await resolveTabRack(3);
        expect(scope).toBe('tab');
        expect(rack.chain).toEqual([]);
    });

    it('keeps side panel pins per tab and forgets them with the tab', async () => {
        await panelPinsStore(4).save(['fx-1', 'fx-2']);
        expect(await panelPinsStore(4).load()).toEqual(['fx-1', 'fx-2']);
        expect(await panelPinsStore(5).load()).toBeUndefined();
        await forgetTab(4);
        expect(await panelPinsStore(4).load()).toBeUndefined();
    });

    it('remembers how rack windows lay out their panels, one at a time by default', async () => {
        expect(await windowLayoutStore.load()).toBe('single');
        await windowLayoutStore.save('stacked');
        expect(await windowLayoutStore.load()).toBe('stacked');
        await windowLayoutStore.save('row');
        expect(await windowLayoutStore.load()).toBe('row');
        localStorage.setItem('audiorack:windowLayout', JSON.stringify('sideways'));
        expect(await windowLayoutStore.load()).toBe('single');
    });

    it('keeps a tab without pins apart from one that never pinned', async () => {
        await panelPinsStore(4).save([]);
        expect(await panelPinsStore(4).load()).toEqual([]);
    });

    it('validates stored pins', async () => {
        sessionStorage.setItem('audiorack:panelPins:4', JSON.stringify(['a', 3, '', 'a', 'b']));
        expect(await panelPinsStore(4).load()).toEqual(['a', 'b']);
        sessionStorage.setItem('audiorack:panelPins:4', JSON.stringify({ a: 1 }));
        expect(await panelPinsStore(4).load()).toEqual([]);
    });

    it('keeps side panel pins with user presets, dropping stale ones', async () => {
        const eq = createEffect('eq') as Effect;
        const limiter = createEffect('limiter') as Effect;
        const rack = { ...defaultRack(), chain: [eq, limiter] };
        await saveUserPresets([
            { name: 'Pinned', rack, pins: [limiter.id, 'gone', eq.id, limiter.id] },
            { name: 'Plain', rack },
        ]);
        const [pinned, plain] = await loadUserPresets();
        expect(pinned.pins).toEqual([eq.id, limiter.id]);
        expect(plain.pins).toBeUndefined();
    });

    it('validates pins read from preset files', () => {
        const eq = createEffect('eq') as Effect;
        const rack = { ...defaultRack(), chain: [eq] };
        expect(presetPins(rack, [eq.id, 4, ''])).toEqual([eq.id]);
        expect(presetPins(rack, 'nope')).toEqual([]);
        expect(presetPins(rack, undefined)).toEqual([]);
    });

    it('keeps a custom panel order per tab and forgets it with the tab', async () => {
        await panelOrderStore(4).save(['fx-2', 'fx-1']);
        expect(await panelOrderStore(4).load()).toEqual(['fx-2', 'fx-1']);
        expect(await panelOrderStore(5).load()).toBeUndefined();
        sessionStorage.setItem('audiorack:panelOrder:5', JSON.stringify(['a', 3, '', 'a']));
        expect(await panelOrderStore(5).load()).toEqual(['a']);
        await forgetTab(4);
        expect(await panelOrderStore(4).load()).toBeUndefined();
    });

    it('keeps a custom panel order with user presets, completed and validated', async () => {
        const eq = createEffect('eq') as Effect;
        const limiter = createEffect('limiter') as Effect;
        const rack = { ...defaultRack(), chain: [eq, limiter] };
        await saveUserPresets([
            { name: 'Custom', rack, order: [limiter.id, 'gone', eq.id] },
            { name: 'Chain', rack, order: [eq.id, limiter.id] },
        ]);
        const [custom, chain] = await loadUserPresets();
        expect(custom.order).toEqual([limiter.id, eq.id]);
        expect(chain.order).toBeUndefined();
        expect(presetPanelOrder(rack, 'nope')).toEqual([]);
    });
});

describe('copied stack', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('keeps the rack with its on/off, the pins, the order and the processing state', async () => {
        const eq = { ...createEffect('eq'), bypass: true };
        const comp = createEffect('compressor');
        const rack = { ...defaultRack(), bypass: true, chain: [eq, comp] };
        expect(await copiedStackStore.load()).toBeUndefined();
        await copiedStackStore.save({
            rack,
            pins: [comp.id],
            order: [comp.id, eq.id],
            processing: true,
            view: 'sidePanel',
        });
        const pasted = await copiedStackStore.load();
        expect(pasted?.rack.bypass).toBe(true);
        expect(pasted?.rack.chain.map((item) => item.bypass)).toEqual([true, false]);
        expect(pasted?.pins).toEqual([comp.id]);
        expect(pasted?.order).toEqual([comp.id, eq.id]);
        expect(pasted?.processing).toBe(true);
        expect(pasted?.view).toBe('sidePanel');
    });

    it('treats anything else as nothing copied, and cleans up what it can use', () => {
        expect(normalizeCopiedStack(undefined)).toBeUndefined();
        expect(normalizeCopiedStack('rack')).toBeUndefined();
        expect(normalizeCopiedStack({ pins: [] })).toBeUndefined();
        const eq = createEffect('eq');
        const stack = normalizeCopiedStack({
            rack: { ...defaultRack(), chain: [eq] },
            pins: [eq.id, 'gone', 4],
            order: 'nope',
            processing: 'yes',
            view: 'tab',
        });
        expect(stack?.pins).toEqual([eq.id]);
        expect(stack?.order).toEqual([]);
        expect(stack?.processing).toBe(false);
        expect(stack && 'view' in stack).toBe(false);
    });
});
