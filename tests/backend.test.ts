import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBackend, type BackendStatus } from '../src/ui/backend';
import { TelemetryStore } from '../src/ui/telemetry';

type TabListener = (tabId: number, change: { title?: string; status?: string }) => void;

/** Just enough of the extension API for a rack page of tab 7, which is being processed. */
function fakeChrome(title: string, reply: unknown = { capturing: true, sessions: [7] }) {
    const tabListeners = new Set<TabListener>();
    /** What the page sent over its telemetry port. */
    const sent: unknown[] = [];
    const event = (listeners: Set<TabListener>) => ({
        addListener: (listener: TabListener) => listeners.add(listener),
        removeListener: (listener: TabListener) => listeners.delete(listener),
    });
    vi.stubGlobal('location', { search: '?tab=7' });
    vi.stubGlobal('chrome', {
        runtime: {
            id: 'audiorack',
            sendMessage: async () => reply,
            connect: () => ({
                onMessage: { addListener: () => undefined },
                postMessage: (message: unknown) => sent.push(message),
                disconnect: () => undefined,
            }),
        },
        tabs: { get: async () => ({ id: 7, title }), onUpdated: event(tabListeners) },
        storage: { onChanged: event(new Set()) },
    });
    return {
        update: (tabId: number, change: { title?: string; status?: string }) =>
            tabListeners.forEach((listener) => listener(tabId, change)),
        listeners: () => tabListeners.size,
        sent,
    };
}

/** Waits for the status reports queued by the backend. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('extension backend label', () => {
    it("follows the tab's title when the tab moves on to another page", async () => {
        const tab = fakeChrome('First video');
        const backend = await createBackend();
        expect((await backend.status()).label).toBe('First video');
        const reports: BackendStatus[] = [];
        const stop = backend.watchStatus((status) => reports.push(status));
        tab.update(7, { title: 'Second video' });
        await settle();
        expect(reports).toEqual([{ active: true, label: 'Second video', error: undefined }]);
        expect((await backend.status()).label).toBe('Second video');
        stop();
        expect(tab.listeners()).toBe(0);
    });

    it('ignores other tabs and updates without a title', async () => {
        const tab = fakeChrome('First video');
        const backend = await createBackend();
        const reports: BackendStatus[] = [];
        backend.watchStatus((status) => reports.push(status));
        tab.update(8, { title: 'Another tab' });
        tab.update(7, { status: 'loading' });
        await settle();
        expect(reports).toEqual([]);
        expect((await backend.status()).label).toBe('First video');
    });
});

describe('extension backend telemetry', () => {
    it('tells the engine which effects its open displays show', async () => {
        const tab = fakeChrome('A video');
        const backend = await createBackend();
        const store = new TelemetryStore();
        const closeEq = store.watch('eq');
        const disconnect = backend.connect(store);
        const closeSpectrum = store.watch('spectrum');
        closeEq();
        expect(tab.sent).toEqual([
            { type: 'watch', ids: ['eq'] },
            { type: 'watch', ids: ['eq', 'spectrum'] },
            { type: 'watch', ids: ['spectrum'] },
        ]);
        disconnect();
        closeSpectrum();
        expect(tab.sent).toHaveLength(3);
    });

    it('reports a malformed reply from the background as an error', async () => {
        fakeChrome('First video', { capturing: true, sessions: ['7'] });
        const backend = await createBackend();
        const status = await backend.status();
        expect(status.active).toBe(false);
        expect(status.error).toBe('The background sent an unexpected reply.');
    });
});
