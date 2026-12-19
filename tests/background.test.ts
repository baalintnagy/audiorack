import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serially } from '../src/background/serial';

type Listener = (...args: unknown[]) => unknown;

/**
 * Just enough of the extension API for the background worker, with an offscreen document that
 * answers `start` only when the test says so, as a capture takes a while to open.
 */
function fakeChrome() {
    const session = new Map<string, unknown>();
    const local = new Map<string, unknown>();
    const area = (values: Map<string, unknown>) => ({
        get: async (key: string) => (values.has(key) ? { [key]: values.get(key) } : {}),
        set: async (items: Record<string, unknown>) =>
            Object.entries(items).forEach(([key, value]) => values.set(key, value)),
        remove: async (key: string) => void values.delete(key),
    });
    let offscreenOpen = false;
    const messageListeners: Listener[] = [];
    const removedListeners: Listener[] = [];
    /** What the offscreen document received, in order. */
    const offscreen: string[] = [];
    const startsWaiting: (() => void)[] = [];
    vi.stubGlobal('chrome', {
        runtime: {
            ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
            getURL: (path: string) => `chrome-extension://audiorack/${path}`,
            getContexts: async () => (offscreenOpen ? [{}] : []),
            onMessage: { addListener: (listener: Listener) => messageListeners.push(listener) },
            sendMessage: async (message: { type: string; tabId: number }) => {
                offscreen.push(`${message.type} ${message.tabId}`);
                if (message.type === 'start') {
                    await new Promise<void>((resolve) => startsWaiting.push(resolve));
                }
                return { ok: true, result: undefined };
            },
        },
        offscreen: {
            Reason: { USER_MEDIA: 'USER_MEDIA' },
            createDocument: async () => {
                offscreenOpen = true;
            },
            closeDocument: async () => {
                offscreenOpen = false;
            },
        },
        tabCapture: { getMediaStreamId: async () => 'stream' },
        action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
        tabs: {
            onRemoved: { addListener: (listener: Listener) => removedListeners.push(listener) },
        },
        storage: { session: area(session), local: area(local) },
    });
    /** Sends a message to the worker as a rack page does, resolving with its reply. */
    const send = (message: object) =>
        new Promise<{ sessions: number[] }>((resolve) =>
            messageListeners.forEach((listener) =>
                listener({ target: 'background', ...message }, {}, resolve),
            ),
        );
    return {
        send,
        closeTab: (tabId: number) => removedListeners.forEach((listener) => listener(tabId)),
        offscreen,
        /** Lets the starts that reached the offscreen document finish. */
        finishStarts: () => startsWaiting.splice(0).forEach((resolve) => resolve()),
        sessions: () => session.get('sessions'),
        isOffscreenOpen: () => offscreenOpen,
    };
}

/** Lets the worker go as far as it can until the offscreen document answers. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Finishes every start as it reaches the offscreen document, until `done` settles. */
async function finishAll(chrome: ReturnType<typeof fakeChrome>, done: Promise<unknown>) {
    let finished = false;
    void done.finally(() => (finished = true));
    while (!finished) {
        await settle();
        chrome.finishStarts();
    }
}

let chrome: ReturnType<typeof fakeChrome>;

beforeEach(async () => {
    chrome = fakeChrome();
    vi.resetModules();
    await import('../src/background/index');
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('background capture', () => {
    it('keeps track of two tabs started at the same time', async () => {
        const both = Promise.all([
            chrome.send({ type: 'start-capture', tabId: 1 }),
            chrome.send({ type: 'start-capture', tabId: 2 }),
        ]);
        await finishAll(chrome, both);
        expect(chrome.sessions()).toEqual([1, 2]);
    });

    it('stops a tab that is stopped while it starts', async () => {
        const started = chrome.send({ type: 'start-capture', tabId: 1 });
        const stopped = chrome.send({ type: 'stop-capture', tabId: 1 });
        await finishAll(chrome, Promise.all([started, stopped]));
        expect(chrome.offscreen).toEqual(['start 1', 'stop 1']);
        expect(chrome.sessions()).toEqual([]);
        expect(chrome.isOffscreenOpen()).toBe(false);
    });

    it('stops a tab that is closed while it starts', async () => {
        const started = chrome.send({ type: 'start-capture', tabId: 1 });
        await settle();
        chrome.closeTab(1);
        await finishAll(chrome, started);
        await settle();
        expect(chrome.offscreen).toEqual(['start 1', 'stop 1']);
        expect(chrome.sessions()).toEqual([]);
    });
});

describe('serial runner', () => {
    it('runs tasks one at a time, and goes on after one fails', async () => {
        const run = serially();
        const order: string[] = [];
        const slow = run(async () => {
            await settle();
            order.push('slow');
        });
        const failing = run(async () => {
            order.push('failing');
            throw new Error('failed');
        });
        const last = run(async () => {
            order.push('last');
            return 3;
        });
        await expect(failing).rejects.toThrow('failed');
        await slow;
        expect(await last).toBe(3);
        expect(order).toEqual(['slow', 'failing', 'last']);
    });
});
